// 这里只检查协议路径。真正读写磁盘前，仍需检查实际路径和链接。
const windowsDeviceName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const portableSegment = /^[a-z0-9_][a-z0-9_.-]*$/i;

export function assertPortableRelativePath(value: string, label: string): void {
  if (
    value
      .split("/")
      .some(
        (segment) =>
          !portableSegment.test(segment) ||
          segment.endsWith(".") ||
          windowsDeviceName.test(segment),
      )
  ) {
    throw new Error(`${label} must use portable relative path segments: ${value}`);
  }
}
