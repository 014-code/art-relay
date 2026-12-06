using System;
using UnityEditor;
using UnityEngine;

public static class VerifyImport
{
    private const string ModelPath = "Assets/Art/Generated/chair.glb";
    private const int ExpectedMeshes = 6;

    public static void Run()
    {
        AssetDatabase.ImportAsset(
            ModelPath, ImportAssetOptions.ForceSynchronousImport | ImportAssetOptions.ForceUpdate);
        var asset = AssetDatabase.LoadAssetAtPath<GameObject>(ModelPath);
        if (asset == null)
            throw new InvalidOperationException($"ArtRelay Unity: no imported GameObject for {ModelPath}");

        var instance = PrefabUtility.InstantiatePrefab(asset) as GameObject;
        if (instance == null)
            throw new InvalidOperationException("ArtRelay Unity: could not instantiate imported model");

        try
        {
            var meshCount = 0;
            var vertices = 0;
            foreach (var filter in instance.GetComponentsInChildren<MeshFilter>(true))
            {
                var mesh = filter.sharedMesh;
                if (mesh == null || mesh.subMeshCount == 0)
                    continue;

                meshCount++;
                vertices += mesh.vertexCount;
            }

            if (!instance.scene.IsValid() || meshCount != ExpectedMeshes || vertices == 0)
                throw new InvalidOperationException(
                    $"ArtRelay Unity: unexpected model geometry: meshes={meshCount} vertices={vertices}");

            var importer = AssetImporter.GetAtPath(ModelPath);
            var package = importer == null
                ? null
                : UnityEditor.PackageManager.PackageInfo.FindForAssembly(importer.GetType().Assembly);
            if (package == null || package.name != "com.unity.cloud.gltfast")
                throw new InvalidOperationException("ArtRelay Unity: GLB was not imported by Unity glTFast");

            Debug.Log($"ARTRELAY_UNITY_IMPORT_OK meshes={meshCount} vertices={vertices} glTFast={package.version}");
        }
        finally
        {
            UnityEngine.Object.DestroyImmediate(instance);
        }
    }
}
