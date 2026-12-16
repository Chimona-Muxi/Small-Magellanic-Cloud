import AppKit

// A captured frame has pixel dimensions, never a preferred window size.
final class SharePreview: NSView {
    override var isOpaque: Bool { true }
    var image: NSImage? { didSet { needsDisplay = true } }

    private var pointer: CGPoint?
    private var flash: NSColor?
    private var clearFlash: Timer?

    func setPointer(_ point: CGPoint?, click: Bool? = nil) {
        pointer = point
        if point == nil || click != nil {
            clearFlash?.invalidate()
            flash = nil
        }
        if let click {
            flash = click ? .systemGreen : .systemOrange
            clearFlash = Timer.scheduledTimer(withTimeInterval: 0.7, repeats: false) { [weak self] _ in
                self?.flash = nil
                self?.needsDisplay = true
            }
        }
        needsDisplay = true
    }

    var pointerLocation: CGPoint? {
        guard let pointer else { return nil }
        return position(pointer.x, pointer.y, in: imageRect).map {
            CGPoint(x: $0.x, y: imageRect.maxY - ($0.y - imageRect.minY))
        }
    }

    var imageRect: CGRect {
        guard let size = image?.size, size.width > 0, size.height > 0 else { return .zero }
        let ratio = min(bounds.width / size.width, bounds.height / size.height)
        let width = size.width * ratio, height = size.height * ratio
        return CGRect(x: bounds.midX - width / 2, y: bounds.midY - height / 2, width: width, height: height)
    }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.black.setFill()
        bounds.fill()
        image?.draw(in: imageRect, from: .zero, operation: .copy, fraction: 1)
        guard let tip = pointerLocation else { return }
        NSGraphicsContext.saveGraphicsState()
        NSBezierPath(rect: imageRect).addClip()
        if let flash {
            flash.setStroke()
            let ring = NSBezierPath(ovalIn: NSRect(x: tip.x-13, y: tip.y-13, width: 26, height: 26))
            ring.lineWidth = 3
            ring.stroke()
        }
        let arrow = NSBezierPath()
        arrow.move(to: tip)
        for (x,y) in [(1,19),(6,14),(10,22),(14,20),(10,12),(17,12)] {
            arrow.line(to: CGPoint(x: tip.x+CGFloat(x), y: tip.y-CGFloat(y)))
        }
        arrow.close()
        NSColor.systemBlue.setFill()
        arrow.fill()
        NSColor.white.setStroke()
        arrow.lineWidth = 1.5
        arrow.stroke()
        NSGraphicsContext.restoreGraphicsState()
    }

    func install(in content: NSView, web: NSView, status: NSTextField, bar: NSStackView) {
        let preview = self
        clipsToBounds = true
        status.font = .systemFont(ofSize: 16, weight: .medium)
        status.lineBreakMode = .byTruncatingTail
        bar.orientation = .horizontal
        bar.spacing = 10
        for view in [web, preview, status, bar] as [NSView] {
            content.addSubview(view)
            view.translatesAutoresizingMaskIntoConstraints = false
        }
        for panel in [web, preview] as [NSView] {
            NSLayoutConstraint.activate([
                panel.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 16),
                panel.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -16),
                panel.topAnchor.constraint(equalTo: content.topAnchor, constant: 48),
                panel.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -64)
            ])
        }
        NSLayoutConstraint.activate([
            status.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 20),
            status.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -20),
            status.topAnchor.constraint(equalTo: content.topAnchor, constant: 14),
            bar.topAnchor.constraint(greaterThanOrEqualTo: preview.bottomAnchor, constant: 4),
            bar.centerXAnchor.constraint(equalTo: content.centerXAnchor),
            bar.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -17)
        ])
    }
}
