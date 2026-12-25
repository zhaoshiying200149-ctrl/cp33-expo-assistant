-- Isolated deployment for the CP33 community preview. The API receives only
-- validated, normalized arguments from the trusted server, never direct clients.
CREATE SCHEMA IF NOT EXISTS cp33_board_preview;
REVOKE ALL ON SCHEMA cp33_board_preview FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS cp33_board_preview.photos (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  object_key text NOT NULL UNIQUE CHECK (object_key ~ '^[0-9a-f]{32}[.]jpg$')
);
CREATE TABLE IF NOT EXISTS cp33_board_preview.signatures (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fingerprint text UNIQUE NOT NULL,
  device text NOT NULL,
  cn text NOT NULL,
  card text NOT NULL DEFAULT '',
  avatar integer REFERENCES cp33_board_preview.photos,
  bunny text,
  images integer[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS signatures_device ON cp33_board_preview.signatures(device);
CREATE TABLE IF NOT EXISTS cp33_board_preview.public_cards (
  device text PRIMARY KEY,
  signature integer NOT NULL REFERENCES cp33_board_preview.signatures
);
CREATE TABLE IF NOT EXISTS cp33_board_preview.threads (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  board text NOT NULL,
  title text NOT NULL,
  updated bigint NOT NULL,
  pinned integer NOT NULL DEFAULT 0,
  post_count integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS thread_pages ON cp33_board_preview.threads(board, pinned DESC, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS single_booth ON cp33_board_preview.threads(board) WHERE left(board,1)='b';
CREATE TABLE IF NOT EXISTS cp33_board_preview.posts (
  thread integer NOT NULL REFERENCES cp33_board_preview.threads ON DELETE CASCADE,
  floor integer NOT NULL,
  signature integer NOT NULL REFERENCES cp33_board_preview.signatures,
  body text NOT NULL,
  tag text NOT NULL,
  images integer[] NOT NULL DEFAULT '{}',
  created bigint NOT NULL,
  nonce text NOT NULL,
  PRIMARY KEY(thread, floor),
  UNIQUE(signature, nonce)
);
CREATE TABLE IF NOT EXISTS cp33_board_preview.admin_sessions (
  digest text PRIMARY KEY,
  expires timestamptz NOT NULL
);
REVOKE ALL ON ALL TABLES IN SCHEMA cp33_board_preview FROM PUBLIC, anon, authenticated;

-- step
CREATE OR REPLACE FUNCTION cp33_board_preview.store_images(keys_ jsonb) RETURNS integer[]
LANGUAGE plpgsql SET search_path = '' AS $body$
DECLARE entry text; pid integer; ids integer[] := '{}';
BEGIN
  FOR entry IN SELECT jsonb_array_elements_text(keys_) LOOP
    INSERT INTO cp33_board_preview.photos(object_key) VALUES(entry) RETURNING id INTO pid;
    ids := array_append(ids,pid);
  END LOOP;
  RETURN ids;
END;
$body$;

-- A post owns its photos. Historical signatures own their own photo sets,
-- retained until neither an old byline nor a public card uses that signature.
CREATE OR REPLACE FUNCTION cp33_board_preview.prune_signature(sid integer) RETURNS integer[]
LANGUAGE plpgsql SET search_path = '' AS $body$
DECLARE ids integer[];
BEGIN
  DELETE FROM cp33_board_preview.signatures s WHERE s.id=sid
    AND NOT EXISTS(SELECT FROM cp33_board_preview.posts p WHERE p.signature=s.id)
    AND NOT EXISTS(SELECT FROM cp33_board_preview.public_cards c WHERE c.signature=s.id)
    RETURNING array_remove(array_append(s.images,s.avatar),NULL::integer) INTO ids;
  RETURN coalesce(ids,'{}'::integer[]);
END;
$body$;

CREATE OR REPLACE FUNCTION cp33_board_preview.forget_photos(ids integer[]) RETURNS jsonb
LANGUAGE sql SET search_path = '' AS $body$
  WITH removed AS (
    DELETE FROM cp33_board_preview.photos WHERE id=ANY(ids) RETURNING object_key
  )
  SELECT coalesce(jsonb_agg(object_key),'[]'::jsonb) FROM removed;
$body$;

-- step
CREATE OR REPLACE FUNCTION cp33_board_preview.read_board(a jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $body$
DECLARE
  b text := a->>'board'; cap integer := (a->>'cap')::integer;
  topics jsonb; last_entry jsonb; cursor_ text; total integer;
BEGIN
  SELECT count(*) INTO total FROM cp33_board_preview.threads WHERE board=b;
  SELECT coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object('id',x.id,'title',x.title,'body',x.body,'pinned',nullif(x.pinned,0)))
    ORDER BY x.pinned DESC,x.id DESC),'[]'::jsonb) INTO topics FROM (
      SELECT t.id,t.title,t.pinned,left(p.body,120) AS body
      FROM cp33_board_preview.threads t JOIN cp33_board_preview.posts p ON p.thread=t.id AND p.floor=1
      WHERE t.board=b AND (t.pinned,t.id)<((a->>'pin')::integer,(a->>'before')::bigint)
      ORDER BY t.pinned DESC,t.id DESC LIMIT 21
    ) x;
  IF jsonb_array_length(topics)>20 THEN
    last_entry := topics->19;
    cursor_ := coalesce(last_entry->>'pinned','0')||'-'||(last_entry->>'id');
    topics := topics-20;
  END IF;
  RETURN jsonb_build_object('cap',cap,'topics',topics,'next',cursor_,'total',total);
END;
$body$;

CREATE OR REPLACE FUNCTION cp33_board_preview.read_thread(a jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $body$
DECLARE t cp33_board_preview.threads%ROWTYPE; rows_ jsonb; cap integer := (a->>'cap')::integer;
BEGIN
  SELECT * INTO t FROM cp33_board_preview.threads
    WHERE board=a->>'board' AND (cap=1 OR id=(a->>'id')::integer);
  IF NOT FOUND THEN
    IF cap=1 THEN RETURN '{"posts":[],"total":0}'::jsonb; END IF;
    RETURN '{"error":"帖子不存在","status":404}'::jsonb;
  END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.floor),'[]'::jsonb) INTO rows_ FROM (
    SELECT -p.signature AS author,coalesce(c.cn,s.cn) AS cn,
      coalesce(to_jsonb(c.avatar),to_jsonb(c.bunny),to_jsonb(s.avatar),to_jsonb(s.bunny)) AS avatar,
      p.floor,p.body,p.tag,p.images,p.created
    FROM cp33_board_preview.posts p JOIN cp33_board_preview.signatures s ON s.id=p.signature
    LEFT JOIN cp33_board_preview.public_cards m ON m.device=s.device
    LEFT JOIN cp33_board_preview.signatures c ON c.id=m.signature
    WHERE p.thread=t.id AND p.floor<coalesce((a->>'before')::bigint,
      (SELECT max(p2.floor)+1 FROM cp33_board_preview.posts p2 WHERE p2.thread=t.id))
    ORDER BY p.floor DESC LIMIT 30
  ) x;
  RETURN jsonb_build_object('topic',to_jsonb(t)-'post_count','posts',rows_,
    'total',(SELECT count(*) FROM cp33_board_preview.posts p WHERE p.thread=t.id));
END;
$body$;

-- step
CREATE OR REPLACE FUNCTION cp33_board_preview.read_public(action_ text,a jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $body$
DECLARE result jsonb; dev text := a->>'device';
BEGIN
  IF action_='stats' THEN
    SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO result FROM (
      SELECT t.board,count(*) AS messages,count(DISTINCT t.id) AS threads,count(DISTINCT s.device) AS people
      FROM cp33_board_preview.threads t JOIN cp33_board_preview.posts p ON t.id=p.thread
      JOIN cp33_board_preview.signatures s ON s.id=p.signature GROUP BY t.board
    ) x;
    RETURN result;
  ELSIF action_='board' THEN RETURN cp33_board_preview.read_board(a);
  ELSIF action_='thread' THEN RETURN cp33_board_preview.read_thread(a);
  ELSIF action_='photo' THEN
    SELECT jsonb_build_object('key',object_key) INTO result FROM cp33_board_preview.photos WHERE id=(a->>'id')::integer;
    RETURN coalesce(result,'{"status":404,"error":"照片不存在"}'::jsonb);
  ELSIF action_='profile' THEN
    SELECT jsonb_strip_nulls(jsonb_build_object('avatar',coalesce(to_jsonb(c.avatar),to_jsonb(c.bunny)),
      'cn',c.cn,'card',c.card,'images',nullif(c.images,'{}'::integer[]))) INTO result
    FROM cp33_board_preview.signatures s
    JOIN cp33_board_preview.public_cards m ON m.device=s.device
    JOIN cp33_board_preview.signatures c ON c.id=m.signature
    WHERE s.id=(a->>'id')::integer AND EXISTS (SELECT FROM cp33_board_preview.posts p WHERE p.signature=s.id);
    RETURN coalesce(result,'{"status":404,"error":"未找到名片"}'::jsonb);
  ELSIF action_='card/status' THEN
    RETURN jsonb_build_object('published',EXISTS(
        SELECT FROM cp33_board_preview.public_cards c WHERE c.device=dev
      ),'owns',EXISTS(
        SELECT FROM cp33_board_preview.signatures s WHERE s.id=(a->>'id')::integer AND s.device=dev
      ));
  ELSIF action_='ownership' THEN
    IF NOT EXISTS(SELECT FROM cp33_board_preview.threads t WHERE t.id=(a->>'id')::integer AND t.board=a->>'board') THEN
      RETURN '{"status":404,"error":"帖子不存在"}'::jsonb;
    END IF;
    RETURN jsonb_build_object(
      'topic',EXISTS(SELECT FROM cp33_board_preview.posts p JOIN cp33_board_preview.signatures s ON s.id=p.signature
        WHERE p.thread=(a->>'id')::integer AND p.floor=1 AND s.device=dev),
      'floors',coalesce((SELECT jsonb_agg(p.floor ORDER BY p.floor) FROM cp33_board_preview.posts p
        JOIN cp33_board_preview.signatures s ON s.id=p.signature
        WHERE p.thread=(a->>'id')::integer AND s.device=dev),'[]'::jsonb));
  END IF;
  RETURN '{"status":404,"error":"未找到请求内容"}'::jsonb;
END;
$body$;

-- step
CREATE OR REPLACE FUNCTION cp33_board_preview.publish(action_ text,a jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $body$
DECLARE
  card jsonb := a->'signature'; dev text := card->>'device'; fp text := card->>'fingerprint';
  b text := a->>'board'; cap integer := (a->>'cap')::integer; tid integer := (a->>'thread')::integer;
  n integer; sid integer; old_sid integer; existing jsonb; avatar_id integer;
  now_ms bigint := floor(extract(epoch FROM clock_timestamp())*1000);
  keep jsonb := '[]'; purge jsonb := '[]';
BEGIN
  SELECT signature INTO old_sid FROM cp33_board_preview.public_cards WHERE device=dev;
  IF action_='card/save' AND old_sid IS NULL THEN RETURN '{"published":false}'::jsonb; END IF;
  SELECT id INTO sid FROM cp33_board_preview.signatures WHERE fingerprint=fp AND device=dev;
  IF sid IS NULL AND card ? 'ref' THEN RETURN '{"status":410,"error":"名片已过期"}'::jsonb; END IF;
  IF action_='post' THEN
    SELECT jsonb_build_object('thread',thread,'floor',floor,'ref',fp) INTO existing
      FROM cp33_board_preview.posts WHERE signature=sid AND nonce=a->>'nonce';
    IF FOUND THEN RETURN existing; END IF;
    IF cap=1 THEN SELECT id INTO tid FROM cp33_board_preview.threads WHERE board=b; END IF;
    IF tid IS NOT NULL THEN
      IF NOT EXISTS(SELECT FROM cp33_board_preview.threads WHERE id=tid AND board=b) THEN
        RETURN '{"status":404,"error":"帖子不存在"}'::jsonb;
      END IF;
    ELSE
      IF (SELECT count(*) FROM cp33_board_preview.threads WHERE board=b)>=cap THEN
        RETURN '{"status":409,"error":"主帖已满，可以在已有帖子下跟楼"}'::jsonb;
      END IF;
      INSERT INTO cp33_board_preview.threads(board,title,updated) VALUES(b,a->>'title',now_ms) RETURNING id INTO tid;
    END IF;
  END IF;
  IF sid IS NULL THEN
    keep := card->'images';
    IF card ? 'avatar' THEN
      INSERT INTO cp33_board_preview.photos(object_key) VALUES(card->>'avatar') RETURNING id INTO avatar_id;
      keep := keep||jsonb_build_array(card->>'avatar');
    END IF;
    INSERT INTO cp33_board_preview.signatures(fingerprint,device,cn,card,avatar,bunny,images)
      VALUES(fp,dev,card->>'cn',card->>'card',avatar_id,card->>'bunny',cp33_board_preview.store_images(card->'images'))
      RETURNING id INTO sid;
  END IF;
  IF NOT (card ? 'ref') AND sid IS DISTINCT FROM old_sid THEN
    INSERT INTO cp33_board_preview.public_cards(device,signature) VALUES(dev,sid)
      ON CONFLICT(device) DO UPDATE SET signature=excluded.signature;
    IF old_sid IS NOT NULL THEN
      purge := cp33_board_preview.forget_photos(cp33_board_preview.prune_signature(old_sid));
    END IF;
  END IF;
  IF action_='card/save' THEN
    RETURN jsonb_build_object('published',true,'ref',fp,'_keep',keep,'_purge',purge);
  END IF;
  SELECT coalesce(max(floor),0)+1 INTO n FROM cp33_board_preview.posts WHERE thread=tid;
  UPDATE cp33_board_preview.threads SET updated=now_ms,post_count=post_count+1 WHERE id=tid;
  INSERT INTO cp33_board_preview.posts(thread,floor,signature,body,tag,images,created,nonce)
    VALUES(tid,n,sid,a->>'body',a->>'tag',cp33_board_preview.store_images(a->'images'),now_ms,a->>'nonce');
  RETURN jsonb_build_object('thread',tid,'floor',n,'ref',fp,'_keep',keep||(a->'images'),'_purge',purge);
END;
$body$;

-- step
CREATE OR REPLACE FUNCTION cp33_board_preview.moderate(action_ text,a jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $body$
DECLARE
  sid text := a->>'sid'; tid integer := (a->>'id')::integer; dev text;
  owner_ text := a->>'device'; floor_ integer := (a->>'floor')::integer; sig_id integer;
  keys_ integer[]; sigs integer[]; old_id integer; x integer;
BEGIN
  IF action_='edit-title' THEN
    IF NOT EXISTS(SELECT FROM cp33_board_preview.threads t
      JOIN cp33_board_preview.posts p ON p.thread=t.id AND p.floor=1
      JOIN cp33_board_preview.signatures s ON s.id=p.signature
      WHERE t.id=tid AND t.board=a->>'board' AND s.device=owner_) THEN
      RETURN '{"status":403,"error":"只能修改自己发布的帖子标题"}'::jsonb;
    END IF;
    UPDATE cp33_board_preview.threads SET title=a->>'title' WHERE id=tid;
    RETURN '{}'::jsonb;
  END IF;
  IF action_='delete-post' THEN
    SELECT p.signature INTO sig_id FROM cp33_board_preview.threads t
      JOIN cp33_board_preview.posts p ON p.thread=t.id
      JOIN cp33_board_preview.signatures s ON s.id=p.signature
      WHERE t.id=tid AND t.board=a->>'board' AND p.floor=floor_ AND s.device=owner_;
    IF NOT FOUND THEN RETURN '{"status":403,"error":"只能删除自己发布的留言"}'::jsonb; END IF;
    IF floor_>1 THEN
      SELECT array_agg(image_id) INTO keys_ FROM cp33_board_preview.posts p,unnest(p.images) AS image_id
        WHERE p.thread=tid AND p.floor=floor_;
      DELETE FROM cp33_board_preview.posts WHERE thread=tid AND floor=floor_;
      UPDATE cp33_board_preview.threads SET post_count=(SELECT count(*) FROM cp33_board_preview.posts WHERE thread=tid) WHERE id=tid;
      IF NOT EXISTS(SELECT FROM cp33_board_preview.signatures s JOIN cp33_board_preview.posts p ON s.id=p.signature WHERE s.device=owner_) THEN
        DELETE FROM cp33_board_preview.public_cards WHERE device=owner_ RETURNING signature INTO old_id;
        IF old_id IS NOT NULL AND old_id<>sig_id THEN keys_ := keys_||cp33_board_preview.prune_signature(old_id); END IF;
      END IF;
      keys_ := keys_||cp33_board_preview.prune_signature(sig_id);
      RETURN jsonb_build_object('_purge',cp33_board_preview.forget_photos(coalesce(keys_,'{}'::integer[])));
    END IF;
    sigs := ARRAY(SELECT DISTINCT signature FROM cp33_board_preview.posts WHERE thread=tid);
    keys_ := ARRAY(SELECT unnest(images) FROM cp33_board_preview.posts WHERE thread=tid);
    DELETE FROM cp33_board_preview.threads WHERE id=tid;
    FOREACH x IN ARRAY sigs LOOP
      SELECT device INTO dev FROM cp33_board_preview.signatures WHERE id=x;
      IF NOT EXISTS(SELECT FROM cp33_board_preview.signatures s JOIN cp33_board_preview.posts p ON s.id=p.signature WHERE s.device=dev) THEN
        DELETE FROM cp33_board_preview.public_cards WHERE device=dev RETURNING signature INTO old_id;
        IF old_id IS NOT NULL THEN keys_ := keys_||cp33_board_preview.prune_signature(old_id); END IF;
      END IF;
      keys_ := keys_||cp33_board_preview.prune_signature(x);
    END LOOP;
    RETURN jsonb_build_object('_purge',cp33_board_preview.forget_photos(keys_));
  END IF;
  IF action_='admin/login' THEN
    DELETE FROM cp33_board_preview.admin_sessions WHERE expires<=now() OR digest=a->>'previous';
    DELETE FROM cp33_board_preview.admin_sessions WHERE digest IN (
      SELECT digest FROM cp33_board_preview.admin_sessions ORDER BY expires DESC OFFSET 9
    );
    INSERT INTO cp33_board_preview.admin_sessions VALUES(sid,now()+interval '1 hour');
    RETURN '{"active":true}'::jsonb;
  ELSIF action_='admin/logout' THEN
    DELETE FROM cp33_board_preview.admin_sessions WHERE digest=sid;
    RETURN '{}'::jsonb;
  END IF;
  IF NOT EXISTS(SELECT FROM cp33_board_preview.admin_sessions WHERE digest=sid AND expires>now()) THEN
    IF action_='admin/status' THEN RETURN '{"active":false}'::jsonb; END IF;
    RETURN '{"status":401,"error":"请先登录管理员账号"}'::jsonb;
  END IF;
  IF action_='admin/status' THEN RETURN '{"active":true}'::jsonb; END IF;
  IF NOT EXISTS(SELECT FROM cp33_board_preview.threads WHERE id=tid AND board=a->>'board') THEN
    RETURN '{"status":404,"error":"帖子不存在"}'::jsonb;
  END IF;
  IF action_='admin/pin' THEN
    UPDATE cp33_board_preview.threads SET pinned=(a->>'pinned')::boolean::integer WHERE id=tid;
    RETURN '{}'::jsonb;
  END IF;
  IF action_<>'admin/delete' THEN RETURN '{"status":404,"error":"未找到请求内容"}'::jsonb; END IF;
  sigs := ARRAY(SELECT DISTINCT signature FROM cp33_board_preview.posts WHERE thread=tid);
  keys_ := ARRAY(SELECT unnest(images) FROM cp33_board_preview.posts WHERE thread=tid);
  DELETE FROM cp33_board_preview.threads WHERE id=tid;
  FOREACH x IN ARRAY sigs LOOP
    SELECT device INTO dev FROM cp33_board_preview.signatures WHERE id=x;
    IF NOT EXISTS(SELECT FROM cp33_board_preview.signatures s JOIN cp33_board_preview.posts p ON s.id=p.signature WHERE s.device=dev) THEN
      DELETE FROM cp33_board_preview.public_cards WHERE device=dev RETURNING signature INTO old_id;
      IF old_id IS NOT NULL THEN keys_ := keys_||cp33_board_preview.prune_signature(old_id); END IF;
    END IF;
    keys_ := keys_||cp33_board_preview.prune_signature(x);
  END LOOP;
  RETURN jsonb_build_object('_purge',cp33_board_preview.forget_photos(keys_));
END;
$body$;

-- step
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA cp33_board_preview FROM PUBLIC, anon, authenticated;
-- Install the public function and its permissions atomically. No direct table
-- grants, viewer db access or client-provided SQL are required.
DO $install$
BEGIN
  CREATE OR REPLACE FUNCTION public.cp33_board_preview_api(p_action text, p_args jsonb)
  RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
  AS $body$
  BEGIN
    IF p_action IN ('post','card/save','edit-title','delete-post','admin/login','admin/logout','admin/pin','admin/delete') THEN
      -- A write is one compact SQL transaction. Serialize board caps, floor
      -- allocation, idempotent retries and cross-board card reclamation.
      PERFORM pg_catalog.pg_advisory_xact_lock(330032, 121);
      IF p_action IN ('post','card/save') THEN RETURN cp33_board_preview.publish(p_action,p_args); END IF;
      RETURN cp33_board_preview.moderate(p_action,p_args);
    ELSIF p_action='admin/status' THEN
      RETURN cp33_board_preview.moderate(p_action,p_args);
    END IF;
    RETURN cp33_board_preview.read_public(p_action,p_args);
  END;
  $body$;
  REVOKE ALL ON FUNCTION public.cp33_board_preview_api(text,jsonb) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.cp33_board_preview_api(text,jsonb) TO service_role;
END;
$install$;
NOTIFY pgrst, 'reload schema';
