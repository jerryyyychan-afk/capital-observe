import Foundation
import Vision
import AppKit
struct Box: Codable { let text: String; let x: Double; let y: Double; let w: Double; let h: Double; let confidence: Float }
do {
 guard CommandLine.arguments.count > 1 else { throw NSError(domain: "Missing image", code: 1) }
 let url = URL(fileURLWithPath: CommandLine.arguments[1])
 let request = VNRecognizeTextRequest()
 request.recognitionLevel = .accurate
 request.recognitionLanguages = ["zh-Hans", "en-US"]
 request.usesLanguageCorrection = false
 try VNImageRequestHandler(url: url).perform([request])
 let boxes = (request.results ?? []).compactMap { item -> Box? in
  guard let text = item.topCandidates(1).first else { return nil }
  let b = item.boundingBox
  return Box(text: text.string, x: b.midX, y: 1-b.midY, w: b.width, h: b.height, confidence: text.confidence)
 }
 let data = try JSONEncoder().encode(boxes)
 print(String(data: data, encoding: .utf8)!)
} catch { fputs("\(error)\n", stderr); exit(1) }
