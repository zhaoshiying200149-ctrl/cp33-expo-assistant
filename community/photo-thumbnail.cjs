'use strict'
const {parentPort,workerData}=require('node:worker_threads')
const jpeg=require('jpeg-js')

function thumbnail(bytes){
  const {width,height,data}=jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:16,maxMemoryUsageInMB:96})
  const scale=Math.min(1,480/Math.max(width,height))
  const targetWidth=Math.max(1,Math.round(width*scale))
  const targetHeight=Math.max(1,Math.round(height*scale))
  const pixels=new Uint8Array(targetWidth*targetHeight*4)
  // Average the source pixels in each output cell to keep thin lines legible.
  for(let y=0;y<targetHeight;y++){
    const top=Math.floor(y*height/targetHeight)
    const bottom=Math.floor((y+1)*height/targetHeight)
    for(let x=0;x<targetWidth;x++){
      const left=Math.floor(x*width/targetWidth)
      const right=Math.floor((x+1)*width/targetWidth)
      const area=(right-left)*(bottom-top)
      let red=0,green=0,blue=0
      for(let row=top;row<bottom;row++){
        for(let col=left;col<right;col++){
          const offset=(row*width+col)*4
          red+=data[offset]
          green+=data[offset+1]
          blue+=data[offset+2]
        }
      }
      const offset=(y*targetWidth+x)*4
      pixels[offset]=Math.round(red/area)
      pixels[offset+1]=Math.round(green/area)
      pixels[offset+2]=Math.round(blue/area)
      pixels[offset+3]=255
    }
  }
  const resized=jpeg.encode({width:targetWidth,height:targetHeight,data:pixels},72).data
  return scale===1&&resized.length>=bytes.length?bytes:resized
}

try{
  parentPort.postMessage(thumbnail(workerData))
}catch{
  parentPort.postMessage(null)
}
