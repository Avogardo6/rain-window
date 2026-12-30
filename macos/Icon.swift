import AppKit

// Same 36-unit arch and four rain strokes as the offline favicon.
let directory = URL(fileURLWithPath: CommandLine.arguments[1])
for size in [16,32,128,256,512] {
    for scale in 1...2 {
        let width = size * scale
        let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: width,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        let cg = NSGraphicsContext(bitmapImageRep: image)!.cgContext
        cg.scaleBy(x: CGFloat(width)/1024, y: CGFloat(width)/1024)
        let rect = CGRect(x: 100, y: 100, width: 824, height: 824)
        let path = CGPath(roundedRect: rect, cornerWidth: 183, cornerHeight: 183, transform: nil)
        cg.saveGState()
        cg.setShadow(offset: CGSize(width:0,height:-16), blur: 26, color: CGColor(gray:0,alpha:0.38))
        cg.addPath(path)
        cg.setFillColor(CGColor(red:0.043,green:0.067,blue:0.106,alpha:1))
        cg.fillPath()
        cg.restoreGState()
        cg.addPath(path)
        cg.setStrokeColor(CGColor(gray:1,alpha:0.16))
        cg.setLineWidth(4)
        cg.strokePath()
        cg.translateBy(x: 134, y: 870)
        cg.scaleBy(x: 21, y: -21)
        cg.setStrokeColor(CGColor(red:1,green:0.855,blue:0.627,alpha:1))
        cg.setLineWidth(width <= 32 ? 2.7 : 2.15)
        cg.setLineJoin(.round)
        cg.setLineCap(.round)
        cg.move(to: CGPoint(x:6,y:30))
        cg.addLine(to: CGPoint(x:6,y:16))
        cg.addArc(center: CGPoint(x:18,y:16), radius:12, startAngle:.pi, endAngle:2 * .pi, clockwise:false)
        cg.addLine(to: CGPoint(x:30,y:30))
        cg.closePath()
        for (x,y,u,v) in [(18,5,18,30),(6,18,30,18),(13,10,11,14),(25,11,24,13),(14,22,12,26),(25,23,24,25)] {
            cg.move(to: CGPoint(x:x,y:y))
            cg.addLine(to: CGPoint(x:u,y:v))
        }
        cg.strokePath()
        let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try image.representation(using:.png, properties:[:])!.write(to: directory.appendingPathComponent(name))
    }
}
