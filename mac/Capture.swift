import ScreenCaptureKit
import CoreImage
import Foundation

final class Capture: NSObject, SCStreamOutput, SCStreamDelegate {
    let context = CIContext()
    let queue = DispatchQueue(label: "smc.frames", qos: .userInitiated)
    // Accessed only on queue. While WebKit decodes, retain the newest
    // complete frame so a final click or scroll cannot leave the view stale.
    private var busy = false
    private var pending: (Data, String)?
    var send: ((Data, String, @escaping () -> Void) -> Void)?
    var ended: (() -> Void)?
    var stream: SCStream?

    func begin(_ filter: SCContentFilter) async throws {
        let config = SCStreamConfiguration()
        let size = filter.contentRect.size
        let scale = min(CGFloat(filter.pointPixelScale), 2560 / max(size.width, size.height))
        config.width = max(2, Int(size.width * scale) / 2 * 2)
        config.height = max(2, Int(size.height * scale) / 2 * 2)
        config.ignoreShadowsSingleWindow = true
        config.showsCursor = true
        config.queueDepth = 3
        config.pixelFormat = kCVPixelFormatType_32BGRA
        config.minimumFrameInterval = CMTime(value: 1, timescale: 30)
        let current = SCStream(filter: filter, configuration: config, delegate: self)
        stream = current
        try current.addStreamOutput(self, type: .screen, sampleHandlerQueue: queue)
        try await current.startCapture()
    }
    func stop() {
        stream?.stopCapture(completionHandler: nil)
        stream = nil
    }
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        DispatchQueue.main.async { [weak self] in self?.ended?() }
    }
    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard let attachments = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]],
              let status = attachments.first?[.status] as? Int, status == SCFrameStatus.complete.rawValue,
              let buffer = sample.imageBuffer else { return }
        let image = CIImage(cvPixelBuffer: buffer)
        let quality = CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String)
        guard let data = context.jpegRepresentation(of: image, colorSpace: CGColorSpaceCreateDeviceRGB(), options: [quality: 0.91]) else {
            return
        }
        // Encode in parallel with WebKit, retaining at most one waiting frame.
        let frame = (data, data.base64EncodedString())
        if busy { pending = frame } else { deliver(frame) }
    }
    private func deliver(_ frame: (Data, String)) {
        busy = true
        DispatchQueue.main.async { [self] in
            guard let send else { return }
            send(frame.0, frame.1) {
                self.queue.async {
                    self.busy = false
                    if let latest = self.pending {
                        self.pending = nil
                        self.deliver(latest)
                    }
                }
            }
        }
    }
}
