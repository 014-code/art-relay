import { Box, Text, render, useApp, useInput, useStdout } from "ink";
import { useRef, useState } from "react";
import {
  inspectProject,
  messageOf,
  type Inspection,
  type InspectionOptions,
} from "../inspect/project.js";
import { inspectionCopy } from "../inspect/language.js";
import { previewSync, syncArtifact, type SyncPreview } from "../sync/sync.js";

function InspectionScreen({
  initial,
  options,
}: {
  initial: Inspection;
  options: InspectionOptions;
}) {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState(0);
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState<SyncPreview>();
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const copy = inspectionCopy[options.lang];

  const asset = data.assets[selected];
  const compact = stdout.columns < 90;
  const visibleAssets = compact ? 4 : 8;
  const rows = Math.max(2, Math.min(6, (stdout.rows || 24) - (compact ? 16 : 10)));
  const assetStart = Math.max(0, selected - visibleAssets + 1);
  const references = asset?.references.slice(page * rows, (page + 1) * rows) ?? [];

  async function work(label: string, task: () => Promise<void>) {
    pending.current = true;
    setNotice(label);
    try {
      await task();
    } catch (error) {
      setNotice(`${copy.error}: ${messageOf(error)}`);
    } finally {
      pending.current = false;
    }
  }

  useInput((input, key) => {
    if (pending.current) return;
    if (key.escape) {
      setPreview(undefined);
      setNotice(preview ? copy.canceled : "");
      return;
    }
    if (input === "q") return exit();
    if (preview) {
      const artifactDir = options.artifactDir;
      if (input === "y" && asset && artifactDir && preview.entries[0]?.action !== "unchanged") {
        setPreview(undefined);
        void work(copy.applying, async () => {
          const result = await syncArtifact({
            config: options.config,
            artifactDir,
            assetId: asset.id,
            expectedPreview: preview,
          });
          setNotice(copy.applied(asset.id, result.buildId, data.engine));
        });
      }
      return;
    }
    if (key.upArrow || key.downArrow) {
      setSelected(Math.max(0, Math.min(data.assets.length - 1, selected + (key.upArrow ? -1 : 1))));
      setPage(0);
      setNotice("");
    } else if (input === "[" || input === "]") {
      const lastPage = Math.max(0, Math.ceil((asset?.references.length ?? 0) / rows) - 1);
      setPage(Math.max(0, Math.min(lastPage, page + (input === "[" ? -1 : 1))));
    } else if (input === "s") {
      void work(copy.scanning, async () => {
        setData(await inspectProject(options));
        setSelected(0);
        setPage(0);
        setNotice("");
      });
    } else if (input === "r" && asset) {
      const artifactDir = options.artifactDir;
      if (!artifactDir) setNotice(copy.readonly);
      else if (!data.complete) setNotice(copy.scanRequired);
      else
        void work(copy.checking, async () => {
          setPreview(await previewSync(options.config, artifactDir, asset.id));
          setNotice("");
        });
    }
  });

  const entry = preview?.entries[0];
  return (
    <Box flexDirection="column">
      <Text bold>ArtRelay / {messageOf(data.target)}</Text>
      <Text>{messageOf(data.status)}</Text>
      <Box flexDirection={compact ? "column" : "row"} marginTop={1}>
        <Box flexDirection="column" width={compact ? undefined : 28} marginRight={2}>
          <Text bold>
            {copy.assets} ({data.assets.length})
          </Text>
          {data.assets.slice(assetStart, assetStart + visibleAssets).map((item, index) => (
            <Text key={item.id} wrap="truncate-end" bold={assetStart + index === selected}>
              {assetStart + index === selected ? "> " : "  "}
              {item.id}
            </Text>
          ))}
        </Box>
        {asset && (
          <Box flexDirection="column" flexShrink={1}>
            <Text bold>
              {asset.id} → {asset.resource}
            </Text>
            <Text>
              {!data.complete && asset.references.length === 0
                ? copy.unavailable
                : copy.referenceCount(asset.references.length) +
                  (!data.complete ? ` · ${copy.incomplete}` : "")}
            </Text>
            {references.map(({ scene, object }, index) => (
              <Text key={`${scene}:${object}:${index}`} wrap="truncate-end">
                {messageOf(scene)} :: {messageOf(object)}
              </Text>
            ))}
            {asset.references.length > rows && (
              <Text>
                [ ] {page + 1}/{Math.ceil(asset.references.length / rows)}
              </Text>
            )}
          </Box>
        )}
      </Box>
      {entry && (
        <Box marginTop={1} flexDirection="column">
          <Text bold>
            {copy.preview} · {copy.actions[entry.action]}
          </Text>
          <Text>{entry.destination}</Text>
          <Text>
            SHA-256 {entry.currentSha256?.slice(0, 12) ?? copy.missing} →{" "}
            {entry.nextSha256.slice(0, 12)}
          </Text>
          <Text>
            {copy.build} {preview.buildId} · {copy.referenceCount(asset?.references.length ?? 0)}
          </Text>
          <Text>{entry.action === "unchanged" ? copy.nothing : copy.confirm}</Text>
        </Box>
      )}
      {notice && <Text>{notice}</Text>}
      {!entry && <Text dimColor>{copy.hotkeys}</Text>}
    </Box>
  );
}

export async function showInspection(initial: Inspection, options: InspectionOptions) {
  const application = render(<InspectionScreen initial={initial} options={options} />);
  await application.waitUntilExit();
}
