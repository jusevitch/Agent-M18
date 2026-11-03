/* JXA/AppKit native label worker. Off-host validation is required before release. */
ObjC.import('Foundation');
ObjC.import('AppKit');
function run() {
  const data=$.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
  if(Number(data.length)>150000)throw Error('Input limit');
  const labels=JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data,$.NSUTF8StringEncoding)));
  if(!Array.isArray(labels)||labels.length>15)throw Error('Batch limit');
  const font=$.NSFont.boldSystemFontOfSize(10);
  const attributes=$.NSMutableDictionary.alloc.init;
  attributes.setObjectForKey(font,$.NSFontAttributeName);
  attributes.setObjectForKey($.NSColor.whiteColor,$.NSForegroundColorAttributeName);
  const results=labels.map(label=>{
    if(typeof label!=='string'||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(label))return {label,error:'invalid-label'};
    let encoded;try{encoded=unescape(encodeURIComponent(label)).length;}catch{return {label,error:'invalid-label'};}
    if(encoded>8192)return {label,error:'label-too-long'};
    const text=$.NSAttributedString.alloc.initWithStringAttributes($(label.replace(/[\r\n\t]/g,' ')),attributes);
    const bounds=text.boundingRectWithSizeOptions($.NSMakeSize(1000000,1000000),$.NSStringDrawingUsesLineFragmentOrigin|$.NSStringDrawingUsesFontLeading);
    const left=Math.min(0,bounds.origin.x),top=Math.min(0,bounds.origin.y);
    const width=Math.max(1,Math.ceil(bounds.size.width-left)+4),height=Math.max(1,Math.ceil(bounds.size.height-top)+2);
    if(width>32768||height>32)return {label,error:'label-raster-limit'};
    const scale=Math.min(1,15/height),w=Math.ceil(width*scale),h=Math.ceil(height*scale);
    const bitmap=$.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null,w,h,8,4,true,false,$.NSCalibratedRGBColorSpace,0,0);
    const context=$.NSGraphicsContext.graphicsContextWithBitmapImageRep(bitmap);
    $.NSGraphicsContext.saveGraphicsState;
    try{
      $.NSGraphicsContext.currentContext=context;
      context.shouldAntialias=true;
      const transform=$.NSAffineTransform.transform;
      transform.scaleXByYBy(scale,scale);transform.concat;
      text.drawAtPoint($.NSMakePoint(2-left,1-top));
      context.flushGraphics;
    }finally{$.NSGraphicsContext.restoreGraphicsState;}
    const png=bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG,$.NSDictionary.dictionary);
    if(!png||Number(png.length)>16384)return {label,error:'label-raster-limit'};
    return {label,width:w,height:h,png:ObjC.unwrap(png.base64EncodedStringWithOptions(0))};
  });
  return JSON.stringify(results);
}
