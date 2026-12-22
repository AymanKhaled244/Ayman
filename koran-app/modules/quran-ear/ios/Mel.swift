import Foundation

// Log-Mel-Merkmale: Zeile für Zeile gleich mit src/recitation/acoustic/features.ts.
// Änderungen immer an beiden Stellen (und in android/…/Mel.kt).

private let rate = 16_000
private let nFft = 512
private let win = 400
private let hop = 160
private let bins = nFft / 2 + 1
let melBands = 80
private let logGuard = pow(2.0, -24.0)

struct Mel {
  /// [80][frames], zeilenweise
  let data: [Float]
  let frames: Int
  /// gültige Rahmen (der letzte ist wie in NeMo leer)
  let length: Int
}

private let hann = (0..<win).map { 0.5 - 0.5 * cos(2 * Double.pi * Double($0) / Double(win - 1)) }
private let cosTable = (0..<nFft / 2).map { cos(2 * Double.pi * Double($0) / Double(nFft)) }
private let sinTable = (0..<nFft / 2).map { -sin(2 * Double.pi * Double($0) / Double(nFft)) }
private let reversed = (0..<nFft).map { i in
  (0..<9).reduce(0) { result, bit in (result << 1) | ((i >> bit) & 1) }
}

private func fft(_ re: inout [Double], _ im: inout [Double]) {
  for i in 0..<nFft where reversed[i] > i {
    re.swapAt(i, reversed[i])
    im.swapAt(i, reversed[i])
  }
  var size = 2
  while size <= nFft {
    let half = size / 2
    let step = nFft / size
    for start in stride(from: 0, to: nFft, by: size) {
      for k in 0..<half {
        let c = cosTable[k * step]
        let s = sinTable[k * step]
        let a = start + k
        let b = a + half
        let tr = re[b] * c - im[b] * s
        let ti = re[b] * s + im[b] * c
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
    size *= 2
  }
}

private let linearStep = 200.0 / 3
private let logStep = log(6.4) / 27

private func hzToMel(_ hz: Double) -> Double {
  hz < 1000 ? hz / linearStep : 15 + log(hz / 1000) / logStep
}

private func melToHz(_ mel: Double) -> Double {
  mel < 15 ? mel * linearStep : 1000 * exp((mel - 15) * logStep)
}

/// Mel-Filterbank nach Slaney: [80][257]
private let bank: [Double] = {
  let top = hzToMel(Double(rate) / 2)
  let edges = (0..<melBands + 2).map { melToHz(top * Double($0) / Double(melBands + 1)) }
  var fb = [Double](repeating: 0, count: melBands * bins)
  for m in 0..<melBands {
    let (lo, mid, hi) = (edges[m], edges[m + 1], edges[m + 2])
    for k in 0..<bins {
      let hz = Double(k) * Double(rate) / Double(nFft)
      let v = min((hz - lo) / (mid - lo), (hi - hz) / (hi - mid))
      if v > 0 { fb[m * bins + k] = v * 2 / (hi - lo) }
    }
  }
  return fb
}()

/// - Parameter samples: 16 kHz mono
func melFeatures(_ samples: [Int16]) -> Mel {
  let total = samples.count
  let length = total / hop
  let frames = length + 1
  let bank = bank
  var data = [Float](repeating: 0, count: melBands * frames)
  var re = [Double](repeating: 0, count: nFft)
  var im = [Double](repeating: 0, count: nFft)
  let pad = (nFft - win) / 2
  for t in 0..<length {
    for i in 0..<nFft {
      re[i] = 0
      im[i] = 0
    }
    let first = t * hop + pad - nFft / 2
    for n in 0..<win {
      let i = first + n
      if i < 0 || i >= total { continue }
      let x = Double(samples[i]) - (i > 0 ? 0.97 * Double(samples[i - 1]) : 0)
      re[pad + n] = x / 32768 * hann[n]
    }
    fft(&re, &im)
    for m in 0..<melBands {
      var sum = 0.0
      let row = m * bins
      for k in 0..<bins {
        let f = bank[row + k]
        if f != 0 { sum += f * (re[k] * re[k] + im[k] * im[k]) }
      }
      data[m * frames + t] = Float(log(sum + logGuard))
    }
  }
  for m in 0..<melBands {
    let row = m * frames
    var mean = 0.0
    for t in 0..<length { mean += Double(data[row + t]) }
    mean /= Double(max(1, length))
    var variance = 0.0
    for t in 0..<length {
      let d = Double(data[row + t]) - mean
      variance += d * d
    }
    let std = (variance / Double(max(1, length - 1))).squareRoot() + 1e-5
    for t in 0..<length { data[row + t] = Float((Double(data[row + t]) - mean) / std) }
  }
  return Mel(data: data, frames: frames, length: length)
}
