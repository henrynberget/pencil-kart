#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import "PaperCamera.h"

@interface PencilKart : NSObject <NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate>
@property (strong) NSWindow *window;
@property (strong) WKWebView *view;
@property (strong) id keyboardMonitor;
@property BOOL editingSketchbook;
@property (strong) PaperCamera *paperCamera;
@end

@implementation PencilKart
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    NSMenu *bar = [NSMenu new];
    NSMenuItem *appItem = [bar addItemWithTitle:@"" action:nil keyEquivalent:@""];
    NSMenu *appMenu = [[NSMenu alloc] initWithTitle:@"Pencil Kart"];
    [appMenu addItemWithTitle:@"About Pencil Kart" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [appMenu addItem:[NSMenuItem separatorItem]];
    [appMenu addItemWithTitle:@"Hide Pencil Kart" action:@selector(hide:) keyEquivalent:@"h"];
    [appMenu addItemWithTitle:@"Quit Pencil Kart" action:@selector(terminate:) keyEquivalent:@"q"];
    appItem.submenu = appMenu;
    NSMenuItem *viewItem = [bar addItemWithTitle:@"View" action:nil keyEquivalent:@""];
    NSMenu *viewMenu = [[NSMenu alloc] initWithTitle:@"View"];
    NSMenuItem *full = [viewMenu addItemWithTitle:@"Enter Full Screen" action:@selector(toggleFullScreen:) keyEquivalent:@"f"];
    full.keyEquivalentModifierMask = NSEventModifierFlagControl | NSEventModifierFlagCommand;
    viewItem.submenu = viewMenu;
    NSApp.mainMenu = bar;

    NSRect screen = NSScreen.mainScreen.visibleFrame;
    CGFloat width = MIN(1100, screen.size.width * .94);
    CGFloat height = MIN(696, screen.size.height * .88);
    self.window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,width,height)
        styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable
        backing:NSBackingStoreBuffered defer:NO];
    self.window.title = @"Pencil Kart";
    self.window.contentMinSize = NSMakeSize(650,425);
    self.window.collectionBehavior |= NSWindowCollectionBehaviorFullScreenPrimary;
    self.window.releasedWhenClosed = NO;
    WKWebViewConfiguration *configuration = [WKWebViewConfiguration new];
    [configuration.userContentController addScriptMessageHandler:self name:@"sketchbook"];
    [configuration.userContentController addScriptMessageHandler:self name:@"paperCamera"];
    // Driving input is forwarded by AppKit, so WebKit cannot see the original key gesture.
    configuration.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    self.view = [[WKWebView alloc] initWithFrame:self.window.contentView.bounds configuration:configuration];
    self.view.UIDelegate = self;
    self.view.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    self.window.contentView = self.view;
    NSURL *entry = [NSBundle.mainBundle URLForResource:@"index" withExtension:@"html" subdirectory:@"Game"];
    [self.view loadFileURL:entry allowingReadAccessToURL:entry.URLByDeletingLastPathComponent];

    // Physical key codes keep the controls in place across keyboard layouts.
    NSDictionary *codes = @{@13:@"KeyW", @0:@"KeyA", @1:@"KeyS", @2:@"KeyD", @14:@"KeyE",
        @126:@"ArrowUp", @123:@"ArrowLeft", @125:@"ArrowDown", @124:@"ArrowRight", @49:@"Space", @15:@"KeyR", @46:@"KeyM"};
    __weak PencilKart *weakSelf = self;
    self.keyboardMonitor = [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskKeyDown | NSEventMaskKeyUp
        handler:^NSEvent *(NSEvent *event) {
            PencilKart *game = weakSelf;
            NSString *code = codes[@(event.keyCode)];
            BOOL down = event.type == NSEventTypeKeyDown;
            if (event.window != game.window || game.editingSketchbook || !code ||
                (down && (event.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagControl | NSEventModifierFlagOption)))) return event;
            NSString *script = [NSString stringWithFormat:@"window.pencilKart && pencilKart.key('%@',%@,%@)",
                code, down ? @"true" : @"false", down && event.isARepeat ? @"true" : @"false"];
            [game.view evaluateJavaScript:script completionHandler:nil];
            return nil;
        }];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(suspend:)
        name:NSWindowDidResignKeyNotification object:self.window];
    [self.window center];
    [self.window makeKeyAndOrderFront:nil];
    [self.window makeFirstResponder:self.view];
    [NSApp activateIgnoringOtherApps:YES];
}
- (void)webView:(WKWebView *)webView runOpenPanelWithParameters:(WKOpenPanelParameters *)parameters
    initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray<NSURL *> *))completionHandler {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.title = @"Import a paper track";
    panel.message = @"Choose a photo or scan of one dark loop on plain paper.";
    panel.allowedFileTypes = @[@"jpg", @"jpeg", @"png"];
    [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse response) {
        completionHandler(response == NSModalResponseOK ? panel.URLs : nil);
    }];
}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    if ([message.name isEqualToString:@"paperCamera"] && self.editingSketchbook && !self.paperCamera &&
        message.frameInfo.mainFrame && [message.body isKindOfClass:NSNumber.class]) {
        NSNumber *request = message.body;
        self.paperCamera = [PaperCamera new];
        [self.paperCamera openForWindow:self.window completion:^(NSString *jpeg, NSString *error) {
            self.paperCamera = nil;
            NSArray *args = @[request, jpeg ?: NSNull.null, error ?: NSNull.null];
            NSData *json = [NSJSONSerialization dataWithJSONObject:args options:0 error:nil];
            NSString *script = [NSString stringWithFormat:@"window.pencilKartCamera.apply(null,%@)",
                [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding]];
            [self.view evaluateJavaScript:script completionHandler:nil];
        }];
    }
    if ([message.name isEqualToString:@"sketchbook"] && [message.body isKindOfClass:NSNumber.class])
        self.editingSketchbook = [message.body boolValue];
}
- (void)suspend:(NSNotification *)note {
    [self.view evaluateJavaScript:@"window.pencilKart && pencilKart.suspend()" completionHandler:nil];
}
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return YES; }
- (void)applicationWillTerminate:(NSNotification *)notification {
    if (self.keyboardMonitor) [NSEvent removeMonitor:self.keyboardMonitor];
    [NSNotificationCenter.defaultCenter removeObserver:self];
}
@end

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        NSApplication *app = NSApplication.sharedApplication;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        PencilKart *delegate = [PencilKart new];
        app.delegate = delegate;
        [app run];
        (void)delegate;
    }
    return 0;
}
