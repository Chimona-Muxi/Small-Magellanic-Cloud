import AppKit

// A captured frame has pixel dimensions, never a preferred window size.
final class SharePreview: NSView {
    override var isOpaque: Bool { true }
    var image: NSImage? { didSet { needsDisplay = true } }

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
