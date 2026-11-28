// Frame -> PNG using Apple's own HDR->SDR rendering (AVAssetImageGenerator), exact times.
// usage: swift grab_frame.swift <video> <out_dir> <t1> [t2 ...]   -> <out_dir>/apple_<t>.png (16-bit, BT.2020 profile)
// Then colour-manage to sRGB with macOS ColorSync:  sips -m "/System/Library/ColorSync/Profiles/sRGB Profile.icc" -s format png in.png --out out.png
import AVFoundation
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let gen = AVAssetImageGenerator(asset: asset)
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
gen.appliesPreferredTrackTransform = true
for s in a[3...] {
    let t = CMTime(seconds: Double(s)!, preferredTimescale: 600)
    let img = try gen.copyCGImage(at: t, actualTime: nil)
    let url = URL(fileURLWithPath: "\(a[2])/apple_\(s).png")
    let dst = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dst, img, nil)
    CGImageDestinationFinalize(dst)
    print("saved \(url.path) \(img.width)x\(img.height) \(img.colorSpace?.name as String? ?? "?")")
}
