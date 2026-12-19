// ============================================================================
// CosmoForge: Signed Android Release Build Automation
// Supports APK and AAB release builds via Unity CLI (--execute-method).
// ============================================================================

namespace CosmoForge.Editor
{
    using System;
    using System.Collections.Generic;
    using System.IO;
    using UnityEditor;
    using UnityEditor.Build.Reporting;
    using UnityEngine;

    /// <summary>
    /// Builds signed Android release packages (.apk or .aab) from Unity batch mode.
    /// </summary>
    public static class CosmoForgeAndroidBuilder
    {
        public static void BuildRelease()
        {
            var args = Environment.GetCommandLineArgs();
            string outputPath = GetArg(args, "-buildOutput") ?? Path.GetFullPath("Build/CosmoForge-release.apk");
            string exportType = (GetArg(args, "-androidExportType") ?? "").Trim().ToLowerInvariant();
            bool buildAppBundle = exportType == "aab" || outputPath.EndsWith(".aab", StringComparison.OrdinalIgnoreCase);

            string keystorePath = GetArg(args, "-androidKeystoreName") ?? Path.GetFullPath("cosmoforge.jks");
            string keystorePass = GetArg(args, "-androidKeystorePass")
                ?? Environment.GetEnvironmentVariable("UNITY_ANDROID_KEYSTORE_PASSWORD")
                ?? string.Empty;
            string keyaliasName = GetArg(args, "-androidKeyaliasName") ?? "key0";
            string keyaliasPass = GetArg(args, "-androidKeyaliasPass")
                ?? Environment.GetEnvironmentVariable("UNITY_ANDROID_KEY_ALIAS_PASSWORD")
                ?? string.Empty;

            if (!File.Exists(keystorePath))
            {
                Debug.LogError($"[CosmoForgeAndroidBuilder] Keystore file not found at: {keystorePath}");
                EditorApplication.Exit(1);
                return;
            }

            if (string.IsNullOrEmpty(keystorePass) || string.IsNullOrEmpty(keyaliasPass))
            {
                Debug.LogError("[CosmoForgeAndroidBuilder] Missing keystore or key alias password.");
                EditorApplication.Exit(1);
                return;
            }

            string outDir = Path.GetDirectoryName(outputPath);
            if (!string.IsNullOrEmpty(outDir))
            {
                Directory.CreateDirectory(outDir);
            }

            // Switch active build target to Android if needed
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            {
                if (!EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android))
                {
                    Debug.LogError("[CosmoForgeAndroidBuilder] Failed to switch active build target to Android.");
                    EditorApplication.Exit(1);
                    return;
                }
            }

            // Release build flags (non-development)
            EditorUserBuildSettings.development = false;
            EditorUserBuildSettings.allowDebugging = false;
            EditorUserBuildSettings.buildAppBundle = buildAppBundle;

            // Configure custom keystore signing
            PlayerSettings.Android.useCustomKeystore = true;
            PlayerSettings.Android.keystoreName = keystorePath;
            PlayerSettings.Android.keystorePass = keystorePass;
            PlayerSettings.Android.keyaliasName = keyaliasName;
            PlayerSettings.Android.keyaliasPass = keyaliasPass;

            // Gather enabled scenes (prioritize MainSandbox)
            var scenes = new List<string>();
            foreach (var s in EditorBuildSettings.scenes)
            {
                if (s.enabled && File.Exists(s.path))
                {
                    scenes.Add(s.path);
                }
            }
            if (scenes.Count == 0 && File.Exists("Assets/Scenes/MainSandbox.unity"))
            {
                scenes.Add("Assets/Scenes/MainSandbox.unity");
            }

            // Force OpenGLES3 on Android to avoid Vulkan driver/emulator SIGSEGV crashes
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { UnityEngine.Rendering.GraphicsDeviceType.OpenGLES3 });

            var buildOptions = new BuildPlayerOptions
            {
                scenes = scenes.ToArray(),
                locationPathName = outputPath,
                target = BuildTarget.Android,
                targetGroup = BuildTargetGroup.Android,
                options = BuildOptions.None,
            };

            Debug.Log($"[CosmoForgeAndroidBuilder] Starting Android Release {(buildAppBundle ? "AAB" : "APK")} build -> {outputPath}");
            BuildReport report = BuildPipeline.BuildPlayer(buildOptions);
            BuildSummary summary = report.summary;

            if (summary.result == BuildResult.Succeeded)
            {
                Debug.Log($"[CosmoForgeAndroidBuilder] Build Succeeded: {outputPath} ({summary.totalSize / (1024f * 1024f):F2} MB) in {summary.totalTime.TotalSeconds:F1}s");
                return;
            }

            Debug.LogError($"[CosmoForgeAndroidBuilder] Build Failed with result: {summary.result} ({summary.totalErrors} errors)");
            EditorApplication.Exit(1);
        }

        [MenuItem("CosmoForge/Build Android Debug APK")]
        public static void BuildDebugApk()
        {
            var args = Environment.GetCommandLineArgs();
            string outputPath = GetArg(args, "-buildOutput") ?? Path.GetFullPath("Build/CosmoForge-debug.apk");

            string outDir = Path.GetDirectoryName(outputPath);
            if (!string.IsNullOrEmpty(outDir))
            {
                Directory.CreateDirectory(outDir);
            }

            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            {
                if (!EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android))
                {
                    Debug.LogError("[CosmoForgeAndroidBuilder] Failed to switch active build target to Android.");
                    EditorApplication.Exit(1);
                    return;
                }
            }

            EditorUserBuildSettings.development = true;
            EditorUserBuildSettings.allowDebugging = true;
            EditorUserBuildSettings.buildAppBundle = false;
            PlayerSettings.Android.useCustomKeystore = false;

            var scenes = new List<string>();
            foreach (var s in EditorBuildSettings.scenes)
            {
                if (s.enabled && File.Exists(s.path))
                {
                    scenes.Add(s.path);
                }
            }
            if (scenes.Count == 0 && File.Exists("Assets/Scenes/MainSandbox.unity"))
            {
                scenes.Add("Assets/Scenes/MainSandbox.unity");
            }

            // Force OpenGLES3 on Android to avoid Vulkan driver/emulator SIGSEGV crashes
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { UnityEngine.Rendering.GraphicsDeviceType.OpenGLES3 });

            var buildOptions = new BuildPlayerOptions
            {
                scenes = scenes.ToArray(),
                locationPathName = outputPath,
                target = BuildTarget.Android,
                targetGroup = BuildTargetGroup.Android,
                options = BuildOptions.Development,
            };

            Debug.Log($"[CosmoForgeAndroidBuilder] Starting Android Debug APK build -> {outputPath}");
            BuildReport report = BuildPipeline.BuildPlayer(buildOptions);
            BuildSummary summary = report.summary;

            if (summary.result == BuildResult.Succeeded)
            {
                Debug.Log($"[CosmoForgeAndroidBuilder] Debug APK Build Succeeded: {outputPath} ({summary.totalSize / (1024f * 1024f):F2} MB) in {summary.totalTime.TotalSeconds:F1}s");
                return;
            }

            Debug.LogError($"[CosmoForgeAndroidBuilder] Debug APK Build Failed with result: {summary.result} ({summary.totalErrors} errors)");
            EditorApplication.Exit(1);
        }

        private static string GetArg(string[] args, string name)
        {
            for (int i = 0; i < args.Length; i++)
            {
                if (string.Equals(args[i], name, StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    return args[i + 1];
                }
                if (args[i].StartsWith(name + "=", StringComparison.OrdinalIgnoreCase))
                {
                    return args[i].Substring(name.Length + 1);
                }
            }
            return null;
        }
    }
}
