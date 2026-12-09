// Great-circle interpolation with continuous longitudes across the date line.
export function routeLine(points) {
  const rad = Math.PI / 180
  const vector = ([lat, lon]) => [
    Math.cos(lat * rad) * Math.cos(lon * rad),
    Math.cos(lat * rad) * Math.sin(lon * rad),
    Math.sin(lat * rad),
  ]
  const line = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const a = vector(points[i - 1]),
      b = vector(points[i])
    const angle = Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          a.reduce((s, v, j) => s + v * b[j], 0),
        ),
      ),
    )
    const count = Math.max(1, Math.ceil(angle / rad))
    for (let j = 1; j <= count; j++) {
      const t = j / count
      const [x, y, z] = a.map((v, k) =>
        angle < 1e-7 ? b[k] : v * Math.sin(angle * (1 - t)) + b[k] * Math.sin(angle * t),
      )
      const lon = Math.atan2(y, x) / rad
      line.push([
        Math.atan2(z, Math.hypot(x, y)) / rad,
        lon + 360 * Math.round((line.at(-1)[1] - lon) / 360),
      ])
    }
  }
  return line
}

// Triangle excess tolerates ordinary diversions while hiding unrelated callsign matches.
export function plausibleEndpoints(plane, start, end) {
  const distance=([a,b],[c,d])=>{
    const rad=Math.PI/180
    const h=Math.sin((c-a)*rad/2)**2 + Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2
    return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)))
  }
  const here=[plane.lat,plane.lon],direct=distance(start,end)
  return distance(start,here)+distance(here,end)-direct <= Math.max(150,direct*0.2)
}
