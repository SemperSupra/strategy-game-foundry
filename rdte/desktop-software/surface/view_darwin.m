//go:build darwin && cgo

#import <Cocoa/Cocoa.h>

// One main-thread window. Retain the current drawing inputs for AppKit redraws.
@interface GalleryView : NSView
@end

static NSWindow *window;
static GalleryView *view;
static NSMutableArray *labels;
static unsigned int background;
static CGImageRef texture;
static NSPoint origin;
enum { imageWidth = 384, imageHeight = 216 };

static NSColor *rgb(unsigned int c) {
    return [NSColor colorWithDeviceRed:(c & 255) / 255.0
                                green:((c >> 8) & 255) / 255.0
                                 blue:((c >> 16) & 255) / 255.0 alpha:1];
}

@implementation GalleryView
- (BOOL)isFlipped { return YES; }
- (BOOL)isOpaque { return YES; }

- (void)drawRect:(NSRect)dirty {
    [rgb(background) setFill];
    NSRectFill(dirty);
    if (texture) {
        // Quartz images use a bottom-left origin, unlike this flipped view.
        CGContextRef ctx = NSGraphicsContext.currentContext.CGContext;
        CGContextSaveGState(ctx);
        CGContextTranslateCTM(ctx, origin.x, origin.y + imageHeight);
        CGContextScaleCTM(ctx, 1, -1);
        CGContextSetInterpolationQuality(ctx, kCGInterpolationNone);
        CGContextSetBlendMode(ctx, kCGBlendModeCopy);
        CGContextDrawImage(ctx, CGRectMake(0, 0, imageWidth, imageHeight), texture);
        CGContextRestoreGState(ctx);
    }
    for (NSArray *line in labels) {
        [(NSString *)line[0] drawAtPoint:[line[1] pointValue] withAttributes:line[2]];
    }
}
@end

int galleryOpen(int w, int h, const char *title) {
    @autoreleasepool {
        if (window || !NSThread.isMainThread) return 0;
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [NSApp finishLaunching];
        NSRect bounds = NSMakeRect(0, 0, w, h);
        window = [[NSWindow alloc] initWithContentRect:bounds
            styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable
            backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed = NO;
        window.title = [NSString stringWithUTF8String:title];
        window.colorSpace = NSColorSpace.sRGBColorSpace;
        labels = [[NSMutableArray alloc] init];
        view = [[[GalleryView alloc] initWithFrame:bounds] autorelease];
        window.contentView = view;
        [window center];
        [window makeKeyAndOrderFront:nil];
        return window && view && labels && NSEqualRects(view.bounds, bounds);
    }
}

int galleryPoll(void) {
    @autoreleasepool {
        NSEvent *event;
        while ((event = [NSApp nextEventMatchingMask:NSEventMaskAny
            untilDate:NSDate.distantPast inMode:NSDefaultRunLoopMode dequeue:YES])) {
            [NSApp sendEvent:event];
        }
        [NSApp updateWindows];
        return window.isVisible;
    }
}

void galleryBegin(void) {
    @autoreleasepool {
        [labels removeAllObjects];
        if (texture) CGImageRelease(texture);
        texture = NULL;
    }
}

void galleryClear(unsigned int color) { background = color; }

int galleryText(const char *s, int x, int y, int size, unsigned int color) {
    @autoreleasepool {
        NSString *text = [NSString stringWithUTF8String:s];
        if (!text || size <= 0) return 0;
        NSDictionary *style = @{ NSFontAttributeName: [NSFont systemFontOfSize:size],
                                 NSForegroundColorAttributeName: rgb(color) };
        [labels addObject:@[text, [NSValue valueWithPoint:NSMakePoint(x, y)], style]];
        return 1;
    }
}

int galleryTexture(const unsigned char *rgba, int x, int y) {
    @autoreleasepool {
        if (texture) return 0;
        // Copy before returning to Go. The image is opaque, top-down RGBA.
        NSData *bytes = [NSData dataWithBytes:rgba length:imageWidth * imageHeight * 4];
        CGDataProviderRef data = CGDataProviderCreateWithCFData((CFDataRef)bytes);
        CGColorSpaceRef space = CGColorSpaceCreateDeviceRGB();
        if (data && space) {
            texture = CGImageCreate(imageWidth, imageHeight, 8, 32, imageWidth * 4,
                space, kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big,
                data, NULL, false, kCGRenderingIntentDefault);
        }
        if (data) CGDataProviderRelease(data);
        if (space) CGColorSpaceRelease(space);
        origin = NSMakePoint(x, y);
        return texture != NULL;
    }
}

static BOOL available(void) {
    return window.isVisible && !window.isMiniaturized && view.window == window &&
        window.contentView == view && NSEqualRects(view.bounds, NSMakeRect(0, 0, 640, 450));
}

int galleryDisplay(void) {
    @autoreleasepool {
        if (!available() || !texture) return 0;
        [view display];
        [NSApp updateWindows];
        return 1;
    }
}

// AppKit redraw of the window's content view. This does not observe the compositor.
int galleryCapture(const char *path) {
    @autoreleasepool {
        if (!available()) return 0;
        NSRect bounds = view.bounds;
        NSBitmapImageRep *rep = [view bitmapImageRepForCachingDisplayInRect:bounds];
        if (!rep || !((rep.pixelsWide == 640 && rep.pixelsHigh == 450) ||
                      (rep.pixelsWide == 1280 && rep.pixelsHigh == 900))) return 0;
        [view cacheDisplayInRect:bounds toBitmapImageRep:rep];
        NSData *png = [rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
        return png.length && [png writeToFile:[NSString stringWithUTF8String:path] atomically:YES];
    }
}

void galleryClose(void) {
    @autoreleasepool {
        [window close];
        [window release];
        window = nil;
        view = nil;
        galleryBegin();
        [labels release];
        labels = nil;
    }
}
