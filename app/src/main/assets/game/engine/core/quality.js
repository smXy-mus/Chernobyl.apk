export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({ id:"low", renderScale:1, maxWidth:1280, maxHeight:720, maxPixels:921600, shadowMap:512, shadows:false, farLod:42, particles:0.45, textureScale:0.667, textureMaxDimension:1280, postEffects:false, postAmount:0, antialias:false }),
  medium: Object.freeze({ id:"medium", renderScale:1, maxWidth:1280, maxHeight:720, maxPixels:921600, shadowMap:1024, shadows:true, farLod:68, particles:0.75, textureScale:0.667, textureMaxDimension:1280, postEffects:false, postAmount:0, antialias:false }),
  high: Object.freeze({ id:"high", renderScale:1, maxWidth:1920, maxHeight:1080, maxPixels:2073600, shadowMap:2048, shadows:true, farLod:95, particles:1, textureScale:1, textureMaxDimension:1920, postEffects:true, postAmount:1, antialias:false })
});
export function getQuality(id) { return QUALITY_PRESETS[id] || QUALITY_PRESETS.low; }
export function getRenderSize(width,height,preset,deviceRatio=1) {
  const q=getQuality(preset);
  const sourceWidth=Math.max(1,Number(width)||1),sourceHeight=Math.max(1,Number(height)||1);
  // Presets define an exact internal framebuffer, independent of viewport size
  // and devicePixelRatio. The canvas is then stretched to the WebView viewport.
  // This keeps Low/Medium at 720p and High at 1080p on every supported device.
  const pixelRatio=Math.min(q.maxWidth/sourceWidth,q.maxHeight/sourceHeight);
  return {width:q.maxWidth,height:q.maxHeight,pixelRatio};
}
