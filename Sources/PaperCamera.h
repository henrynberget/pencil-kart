#import <Cocoa/Cocoa.h>

@interface PaperCamera : NSObject
- (void)openForWindow:(NSWindow *)window completion:(void (^)(NSString *jpeg, NSString *message))completion;
@end
