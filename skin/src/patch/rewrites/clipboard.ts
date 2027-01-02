// AppKit can fault when Bun asks the pasteboard to convert a PNG to TIFF.
// Inspect only advertised types on focus. For an explicit paste, use Claude's
// existing osascript reader so conversion runs outside the chat process.
export function macClipboardImage(src: string): string | null {
  const marker = "/*mac-clipboard-image*/";
  if (src.includes(marker)) return src;
  const probe = "return Bun.Image.hasClipboardImage()";
  const read = /try\{let ([$\w]+)=Bun\.Image\.fromClipboard\(\)/;
  if (!src.includes(probe) || !read.test(src)) return null;
  if (!src.includes("o.saveImage") && !/\.saveImage\)/.test(src)) return null;

  const check = 'ObjC.import("AppKit"); ObjC.import("stdlib"); ' +
    '$.exit($.NSPasteboard.generalPasteboard.availableTypeFromArray($.NSImage.imageTypes).isNil() ? 1 : 0)';
  const args = JSON.stringify(["/usr/bin/osascript", "-l", "JavaScript", "-e", check]);
  const macProbe = `if(process.platform==="darwin")return (await Bun.spawn(${args},{stdin:"ignore",stdout:"ignore",stderr:"ignore"}).exited)===0;`;
  return src.replace(probe, marker + macProbe + probe)
    .replace(read, 'if(process.platform!=="darwin")$&');
}
