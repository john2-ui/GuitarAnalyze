// Run against the existing WEB_TEST build only. No changes to screen settings,
// keyboard shortcuts, frontmost window or user practice state.
import AppKit
import ApplicationServices

let bundle = URL(fileURLWithPath:#filePath).deletingLastPathComponent().appendingPathComponent("Test.app")
guard Bundle(url:bundle)?.bundleIdentifier == "local.xianpai.Canon.WebTest190",
      AXIsProcessTrusted(), let screen=NSScreen.screens.first else {
    print("Requires a WEB_TEST build and an accessibility-enabled test runner"); exit(2)
}
let secondary=ProcessInfo.processInfo.environment["TEST_SCREEN"]=="secondary"
guard let selected=secondary ? NSScreen.screens.dropFirst().first : screen else {print("Missing display");exit(2)}
let area=selected.visibleFrame
let width=floor(area.width), height=floor(area.height)
let x=area.minX, y=screen.frame.maxY-area.maxY
let test=Process()
test.executableURL=bundle.appendingPathComponent("Contents/MacOS/Xianpai")
test.environment=["TEST_SCRIPT":"tiling.js","TEST_FRESH":"1","TEST_TILES":"1","TEST_SONG":"hotel",
                  "TEST_SCREEN":secondary ? "secondary" : "primary"]
try test.run()
let ax=AXUIElementCreateApplication(test.processIdentifier)
func window() -> AXUIElement? {
    for _ in 0..<60 {
        var raw:CFTypeRef?
        if AXUIElementCopyAttributeValue(ax,"AXWindows" as CFString,&raw) == .success,
           let first=(raw as? [AXUIElement])?.first {return first}
        Thread.sleep(forTimeInterval:0.05)
    }
    return nil
}
guard let win=window() else {print("No test window");exit(1)}
func read(_ name:String) -> AXValue {
    var raw:CFTypeRef?
    guard AXUIElementCopyAttributeValue(win,name as CFString,&raw) == .success else {exit(1)}
    return raw as! AXValue
}
func write(_ name:String,_ value:AXValue) {
    var writable:DarwinBoolean=false
    guard AXUIElementIsAttributeSettable(win,name as CFString,&writable) == .success,
          writable.boolValue, AXUIElementSetAttributeValue(win,name as CFString,value) == .success
    else {print("Cannot set",name);exit(1)}
}
var failures=0
func tile(_ label:String,_ left:CGFloat,_ top:CGFloat,_ w:CGFloat,_ h:CGFloat) {
    var size=CGSize(width:w,height:h), pos=CGPoint(x:x+left,y:y+top)
    let target=CGRect(origin:pos,size:size)
    // AX keeps the top edge fixed and can clamp growth at the bottom of the screen.
    write("AXSize",AXValueCreate(.cgSize,&size)!)
    write("AXPosition",AXValueCreate(.cgPoint,&pos)!)
    write("AXSize",AXValueCreate(.cgSize,&size)!)
    Thread.sleep(forTimeInterval:0.15)
    AXValueGetValue(read("AXSize"),.cgSize,&size)
    AXValueGetValue(read("AXPosition"),.cgPoint,&pos)
    let frame=CGRect(origin:pos,size:size)
    print(label,frame,frame==target ? "OK" : "expected \(target)")
    if frame != target {failures+=1}
}
let a=floor(width/2), b=floor(height/2), c=floor(width/3)
if a>=420 {tile("left",0,0,a,height);tile("right",a,0,width-a,height)}
if c>=420 {tile("third",0,0,c,height)}
if a>=420 && b>=300 {
    tile("top left",0,0,a,b)
    tile("bottom right",a,b,width-a,height-b)
    tile("top half",0,0,width,b)
}
tile("maximize",0,0,width,height)
tile("small",0,0,420,300)
tile("restore",0,0,800,600)
test.waitUntilExit()
exit(failures==0 && test.terminationStatus==0 ? 0 : 1)
