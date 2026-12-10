export function cameraFormat(camera) {
  if (camera.video && /\.m3u8(?:[?#]|$)/i.test(camera.video)) return 'Live video'
  if (camera.publisher?.startsWith('https://www.windy.com/webcams/')) return 'Timelapse'
  if (camera.video) return 'Recent clip'
  if (camera.youtube) return 'Publisher video'
  return camera.image ? 'Snapshot' : 'Listing only'
}
