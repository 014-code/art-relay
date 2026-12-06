using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class ArtRelaySceneScan
{
    [Serializable]
    private sealed class SceneList
    {
        public string[] paths;
    }

    [Serializable]
    private sealed class Reference
    {
        public string scene;
        public string @object;
        public string resource;
    }

    [Serializable]
    private sealed class Report
    {
        public List<string> scanned = new List<string>();
        public List<string> failed = new List<string>();
        public List<Reference> references = new List<Reference>();
    }

    public static void Run()
    {
        var request = JsonUtility.FromJson<SceneList>(File.ReadAllText(Argument("-artRelayScenes")));
        if (request?.paths == null)
            throw new InvalidOperationException("ArtRelay Unity scan: invalid scene request.");

        var report = new Report();
        foreach (var path in request.paths)
        {
            try
            {
                report.references.AddRange(ScanScene(path));
                report.scanned.Add(path);
            }
            catch (Exception error)
            {
                Debug.LogWarning($"ArtRelay Unity scan skipped {path}: {error.Message}");
                report.failed.Add(path);
            }
        }

        File.WriteAllText(Argument("-artRelayReport"), JsonUtility.ToJson(report));
    }

    private static List<Reference> ScanScene(string path)
    {
        var scene = EditorSceneManager.OpenScene(path, OpenSceneMode.Single);
        if (!scene.IsValid() || !scene.isLoaded)
            throw new InvalidOperationException("Could not open the saved scene.");

        var references = new List<Reference>();
        foreach (var root in scene.GetRootGameObjects())
        {
            foreach (var node in root.GetComponentsInChildren<Transform>(true))
            {
                var instance = node.gameObject;
                if (PrefabUtility.GetPrefabInstanceStatus(instance) == PrefabInstanceStatus.MissingAsset)
                    throw new InvalidOperationException("The scene contains a missing Prefab asset.");

                // Only the outermost Prefab instance can directly reference a GLB from this scene.
                if (PrefabUtility.GetOutermostPrefabInstanceRoot(instance) != instance)
                    continue;

                var source = PrefabUtility.GetCorrespondingObjectFromSource(instance);
                var asset = source != null ? AssetDatabase.GetAssetPath(source) : null;
                if (string.IsNullOrEmpty(asset) || !asset.EndsWith(".glb", StringComparison.OrdinalIgnoreCase))
                    continue;

                references.Add(new Reference { scene = path, @object = HierarchyPath(node), resource = asset });
            }
        }
        // Do not save scenes; the next OpenScene or batchmode exit discards editor state.
        return references;
    }

    private static string HierarchyPath(Transform node)
    {
        var names = new Stack<string>();
        for (var current = node; current != null; current = current.parent)
            names.Push(current.name);
        return string.Join("/", names);
    }

    private static string Argument(string key)
    {
        var args = Environment.GetCommandLineArgs();
        var index = Array.IndexOf(args, key);
        if (index < 0 || index + 1 >= args.Length)
            throw new ArgumentException($"ArtRelay Unity scan: missing {key}.");
        return args[index + 1];
    }
}
