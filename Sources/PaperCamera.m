#import "PaperCamera.h"
#import <AVFoundation/AVFoundation.h>
#import <CoreImage/CoreImage.h>

@interface PaperCamera () <AVCaptureVideoDataOutputSampleBufferDelegate>
@property (strong) NSPanel *panel;
@property (strong) NSView *preview;
@property (strong) NSButton *shutter;
@property (strong) NSTextField *hint;
@property (strong) NSButton *settings;
@property (strong) AVCaptureVideoPreviewLayer *previewLayer;
@property (strong) AVCaptureSession *session;
@property (strong) dispatch_queue_t cameraQueue;
@property (copy) void (^completion)(NSString *, NSString *);
// Only the camera queue accesses these flags.
@property BOOL captureNext;
@property BOOL receivedFrame;
@end

@implementation PaperCamera
- (void)openForWindow:(NSWindow *)window completion:(void (^)(NSString *, NSString *))completion {
    self.completion = completion;
    self.cameraQueue = dispatch_queue_create("local.pencilkart.camera", DISPATCH_QUEUE_SERIAL);
    self.panel = [[NSPanel alloc] initWithContentRect:NSMakeRect(0,0,550,376)
        styleMask:NSWindowStyleMaskTitled backing:NSBackingStoreBuffered defer:NO];
    self.panel.title = @"Photograph your paper track";
    self.panel.releasedWhenClosed = NO;
    self.panel.hidesOnDeactivate = NO;
    self.preview = [[NSView alloc] initWithFrame:NSMakeRect(12,60,526,304)];
    self.preview.wantsLayer = YES;
    self.preview.layer.backgroundColor = NSColor.blackColor.CGColor;
    [self.panel.contentView addSubview:self.preview];
    self.hint = [NSTextField labelWithString:@"Starting camera…"];
    self.hint.frame = NSMakeRect(14,10,288,40);
    self.hint.maximumNumberOfLines = 2;
    [self.panel.contentView addSubview:self.hint];
    NSButton *cancel = [NSButton buttonWithTitle:@"Cancel" target:self action:@selector(cancel:)];
    cancel.frame = NSMakeRect(304,14,96,32); cancel.keyEquivalent = @"\033";
    self.shutter = [NSButton buttonWithTitle:@"Take photo" target:self action:@selector(capture:)];
    self.shutter.frame = NSMakeRect(404,14,132,32); self.shutter.keyEquivalent = @"\r"; self.shutter.enabled = NO;
    [self.panel.contentView addSubview:cancel]; [self.panel.contentView addSubview:self.shutter];
    self.settings = [NSButton buttonWithTitle:@"Open Camera Settings" target:self action:@selector(openSettings:)];
    self.settings.frame = NSMakeRect(172,108,182,34);
    [self.preview addSubview:self.settings];
    [window beginSheet:self.panel completionHandler:nil];
    [self startCamera:nil];
}

- (void)openSettings:(id)sender {
    NSURL *url = [NSURL URLWithString:@"x-apple.systempreferences:com.apple.preference.security?Privacy_Camera"];
    [NSWorkspace.sharedWorkspace openURL:url];
}

- (void)startCamera:(id)sender {
    self.settings.hidden = YES;
    self.shutter.title = @"Take photo"; self.shutter.action = @selector(capture:); self.shutter.enabled = NO;
    self.hint.stringValue = @"Starting camera…";
    AVAuthorizationStatus status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
    if (status == AVAuthorizationStatusNotDetermined) {
        self.hint.stringValue = @"Waiting for camera permission…";
        [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL allowed) {
            dispatch_async(dispatch_get_main_queue(), ^{ [self configure:allowed]; });
        }];
    } else [self configure:status == AVAuthorizationStatusAuthorized];
}

- (void)configure:(BOOL)allowed {
    if (!self.completion) return;
    if (!allowed) {
        [self showProblem:@"Allow Pencil Kart in Camera privacy settings, then try again."];
        self.settings.hidden = NO;
        return;
    }
    AVCaptureDevice *device = [AVCaptureDevice defaultDeviceWithMediaType:AVMediaTypeVideo];
    if (!device) { [self showProblem:@"No camera found. Connect a webcam, then try again."]; return; }
    AVCaptureSession *session = [AVCaptureSession new];
    self.session = session;
    AVCaptureVideoPreviewLayer *layer = [AVCaptureVideoPreviewLayer layerWithSession:session];
    self.previewLayer = layer;
    layer.frame = self.preview.bounds;
    layer.videoGravity = AVLayerVideoGravityResizeAspect;
    [self.preview.layer addSublayer:layer];
    [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(cameraError:)
        name:AVCaptureSessionRuntimeErrorNotification object:session];
    dispatch_async(self.cameraQueue, ^{
        if (self.session != session) return;
        self.receivedFrame = NO; self.captureNext = NO;
        NSError *error = nil;
        AVCaptureDeviceInput *input = [AVCaptureDeviceInput deviceInputWithDevice:device error:&error];
        AVCaptureVideoDataOutput *output = [AVCaptureVideoDataOutput new];
        output.alwaysDiscardsLateVideoFrames = YES;
        output.videoSettings = @{(id)kCVPixelBufferPixelFormatTypeKey:@(kCVPixelFormatType_32BGRA)};
        if (!input || ![session canAddInput:input]) {
            [self reportProblem:error.localizedDescription ?: @"The camera is unavailable. Close other camera apps and try again." session:session];
            return;
        }
        [session beginConfiguration];
        [session addInput:input];
        if (![session canAddOutput:output]) {
            [session commitConfiguration];
            [self reportProblem:@"Could not read video from this camera. Reconnect it and try again." session:session];
            return;
        }
        [session addOutput:output];
        // VGA is sufficient for the 720 × 420 tracing sheet and works with older webcams.
        if ([session canSetSessionPreset:AVCaptureSessionPreset640x480])
            session.sessionPreset = AVCaptureSessionPreset640x480;
        [session commitConfiguration];
        [output setSampleBufferDelegate:self queue:self.cameraQueue];
        for (AVCaptureConnection *connection in @[layer.connection ?: NSNull.null,
                [output connectionWithMediaType:AVMediaTypeVideo] ?: NSNull.null]) {
            if ([connection isKindOfClass:AVCaptureConnection.class] && connection.isVideoMirroringSupported) {
                connection.automaticallyAdjustsVideoMirroring = NO;
                connection.videoMirrored = NO;
            }
        }
        [session startRunning];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 8*NSEC_PER_SEC), self.cameraQueue, ^{
            if (self.session == session && !self.receivedFrame)
                [self reportProblem:@"No video arrived. Check the camera connection and try again." session:session];
        });
    });
}
- (void)cameraError:(NSNotification *)note {
    NSError *error = note.userInfo[AVCaptureSessionErrorKey];
    [self reportProblem:error.localizedDescription ?: @"The camera stopped responding. Try again." session:note.object];
}
- (void)reportProblem:(NSString *)message session:(AVCaptureSession *)session {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.completion && self.session == session) [self showProblem:message];
    });
}
- (void)showProblem:(NSString *)message {
    [self stopSession];
    self.hint.stringValue = message;
    self.hint.toolTip = message;
    self.shutter.title = @"Try again"; self.shutter.action = @selector(startCamera:); self.shutter.enabled = YES;
}
- (void)capture:(id)sender {
    AVCaptureSession *session = self.session;
    self.shutter.enabled = NO;
    dispatch_async(self.cameraQueue, ^{
        self.captureNext = YES;
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 3*NSEC_PER_SEC), self.cameraQueue, ^{
            if (self.session == session && self.captureNext)
                [self reportProblem:@"The camera stopped sending frames. Try again." session:session];
        });
    });
}
- (void)cancel:(id)sender { [self finish:nil message:nil]; }
- (void)captureOutput:(AVCaptureOutput *)output didOutputSampleBuffer:(CMSampleBufferRef)sample
       fromConnection:(AVCaptureConnection *)connection {
    AVCaptureSession *session = self.session;
    if (!session || ![session.outputs containsObject:output]) return;
    if (!self.receivedFrame) {
        self.receivedFrame = YES;
        dispatch_async(dispatch_get_main_queue(), ^{
            if (self.session != session) return;
            self.shutter.enabled = YES; self.hint.stringValue = @"Fit the whole loop in the frame.";
        });
    }
    if (!self.captureNext) return;
    self.captureNext = NO;
    CVPixelBufferRef buffer = CMSampleBufferGetImageBuffer(sample);
    if (!buffer) { [self reportProblem:@"Could not read that frame. Try again." session:session]; return; }
    CIImage *frame = [CIImage imageWithCVPixelBuffer:buffer];
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    NSData *data = [[CIContext contextWithOptions:nil] JPEGRepresentationOfImage:frame colorSpace:space options:@{}];
    CGColorSpaceRelease(space);
    NSString *jpeg = [data base64EncodedStringWithOptions:0];
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.session != session) return;
        if (jpeg.length) [self finish:jpeg message:nil];
        else [self showProblem:@"Could not read that frame. Try again."];
    });
}
- (void)stopSession {
    AVCaptureSession *session = self.session;
    if (!session) return;
    self.session = nil;
    [[NSNotificationCenter defaultCenter] removeObserver:self name:AVCaptureSessionRuntimeErrorNotification object:session];
    [self.previewLayer removeFromSuperlayer]; self.previewLayer = nil;
    dispatch_async(self.cameraQueue, ^{
        [session stopRunning];
        for (AVCaptureVideoDataOutput *output in session.outputs) {
            [output setSampleBufferDelegate:nil queue:NULL];
            [session removeOutput:output];
        }
        for (AVCaptureInput *input in session.inputs) [session removeInput:input];
    });
}
- (void)finish:(NSString *)jpeg message:(NSString *)message {
    if (!self.completion) return;
    void (^done)(NSString *, NSString *) = self.completion; self.completion = nil;
    [self stopSession];
    [self.panel.sheetParent endSheet:self.panel];
    [self.panel orderOut:nil];
    dispatch_async(self.cameraQueue, ^{ dispatch_async(dispatch_get_main_queue(), ^{ done(jpeg,message); }); });
}
@end
