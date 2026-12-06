using System;
using System.Globalization;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class VerifySceneReplacement
{
    private const string Chair = "Assets/Art/Generated/chair.glb";
    private const string Table = "Assets/Art/Generated/Furniture/table.glb";
    private const string Copy = "Assets/Art/independent-chair.glb";
    private const string Tavern = "Assets/Scenes/Tavern.unity";
    private const string Camp = "Assets/Scenes/Camp.unity";

    public static void CreateScenes()
    {
        Directory.CreateDirectory("Assets/Scenes");
        var tavern = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        var furniture = new GameObject("Furniture").transform;
        Place(Chair, "Chair_A", furniture, tavern);
        Place(Chair, "Chair_B", furniture, tavern);
        Place(Table, "Table", furniture, tavern);
        Place(Copy, "Chair_Copy", furniture, tavern);
        if (!EditorSceneManager.SaveScene(tavern, Tavern))
            throw new InvalidOperationException("Could not save the Tavern fixture.");

        var camp = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        Place(Chair, "Chair", new GameObject("Props").transform, camp);
        if (!EditorSceneManager.SaveScene(camp, Camp))
            throw new InvalidOperationException("Could not save the Camp fixture.");
    }

    public static void Check()
    {
        var args = Environment.GetCommandLineArgs();
        var index = Array.IndexOf(args, "-artRelayExpectedHeight");
        if (index < 0 || index + 1 >= args.Length ||
            !float.TryParse(args[index + 1], NumberStyles.Float, CultureInfo.InvariantCulture, out var expected))
            throw new ArgumentException("Pass -artRelayExpectedHeight <number>.");

        var tavern = EditorSceneManager.OpenScene(Tavern, OpenSceneMode.Single);
        var a = CheckChair(tavern, "Furniture", "Chair_A", expected);
        var b = CheckChair(tavern, "Furniture", "Chair_B", expected);
        var independent = CheckChair(tavern, "Furniture", "Chair_Copy", 0.79f);
        if (Find(tavern, "Furniture", "Table").Find("Top") == null)
            throw new InvalidOperationException("The table no longer has its expected imported mesh.");
        var camp = EditorSceneManager.OpenScene(Camp, OpenSceneMode.Single);
        var c = CheckChair(camp, "Props", "Chair", expected);
        Debug.Log($"ARTRELAY_UNITY_SCENE_REPLACEMENT_OK shared={a:F2},{b:F2},{c:F2} independent={independent:F2}");
    }

    private static void Place(string path, string name, Transform parent, Scene scene)
    {
        var asset = AssetDatabase.LoadAssetAtPath<GameObject>(path);
        var instance = asset == null ? null : PrefabUtility.InstantiatePrefab(asset, scene) as GameObject;
        if (instance == null)
            throw new InvalidOperationException($"Could not instantiate {path}.");
        instance.name = name;
        instance.transform.SetParent(parent, false);
    }

    private static Transform Find(Scene scene, string parent, string name)
    {
        foreach (var root in scene.GetRootGameObjects())
        {
            if (root.name == parent && root.transform.Find(name) is Transform instance)
                return instance;
        }
        throw new InvalidOperationException($"Missing {parent}/{name} in {scene.path}.");
    }

    private static float CheckChair(Scene scene, string parent, string name, float expected)
    {
        var backrest = Find(scene, parent, name).Find("Backrest");
        if (backrest == null || Mathf.Abs(backrest.localPosition.y - expected) > 0.001f)
            throw new InvalidOperationException(
                $"Unexpected backrest in {scene.path}/{parent}/{name}: {backrest?.localPosition.y}; expected {expected}.");
        return backrest.localPosition.y;
    }
}
