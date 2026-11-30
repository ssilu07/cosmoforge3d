namespace CosmoForge.Editor
{
    using UnityEditor;
    using UnityEditor.Build;
    using UnityEngine;

    /// <summary>
    /// Imports CosmoForge app icon textures and assigns Default, Android Adaptive, Round, and Legacy icons.
    /// </summary>
    public static class CosmoForgeIconSetter
    {
        private const string MainIconPath = "Assets/Icons/CosmoForgeIcon.png";
        private const string AdaptiveBgPath = "Assets/Icons/CosmoForgeAdaptiveBg.png";
        private const string AdaptiveFgPath = "Assets/Icons/CosmoForgeAdaptiveFg.png";

        [MenuItem("CosmoForge/Apply App Icons")]
        public static void ApplyAppIcons()
        {
            ConfigureImporter(MainIconPath, false);
            ConfigureImporter(AdaptiveBgPath, false);
            ConfigureImporter(AdaptiveFgPath, true);
            AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);

            var mainTex = AssetDatabase.LoadAssetAtPath<Texture2D>(MainIconPath);
            var bgTex = AssetDatabase.LoadAssetAtPath<Texture2D>(AdaptiveBgPath);
            var fgTex = AssetDatabase.LoadAssetAtPath<Texture2D>(AdaptiveFgPath);

            if (mainTex == null || bgTex == null || fgTex == null)
            {
                Debug.LogError("[CosmoForgeIconSetter] Failed to load one or more icon textures under Assets/Icons/.");
                return;
            }

            if (string.IsNullOrEmpty(PlayerSettings.productName) ||
                PlayerSettings.productName.Contains("template.urp-blank"))
            {
                PlayerSettings.productName = "CosmoForge";
            }

            // Default fallback application icon
            PlayerSettings.SetIcons(NamedBuildTarget.Unknown, new[] { mainTex }, IconKind.Application);

            // Platform-specific icons (Android Adaptive, Round, Legacy; iOS if supported)
            AssignPlatformIcons(NamedBuildTarget.Android, BuildTargetGroup.Android, mainTex, bgTex, fgTex);
            AssignPlatformIcons(NamedBuildTarget.iOS, BuildTargetGroup.iOS, mainTex, bgTex, fgTex);

            AssetDatabase.SaveAssets();
            Debug.Log("[CosmoForgeIconSetter] Successfully applied CosmoForge app icons to ProjectSettings.");
        }

        private static void ConfigureImporter(string assetPath, bool alphaIsTransparency)
        {
            var importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer == null) return;

            importer.textureType = TextureImporterType.Default;
            importer.sRGBTexture = true;
            importer.mipmapEnabled = false;
            importer.alphaIsTransparency = alphaIsTransparency;
            importer.textureCompression = TextureImporterCompression.Uncompressed;
            importer.npotScale = TextureImporterNPOTScale.None;
            importer.SaveAndReimport();
        }

        private static void AssignPlatformIcons(
            NamedBuildTarget target,
            BuildTargetGroup group,
            Texture2D mainTex,
            Texture2D bgTex,
            Texture2D fgTex)
        {
            var kinds = PlayerSettings.GetSupportedIconKindsForPlatform(group);
            if (kinds == null || kinds.Length == 0) return;

            foreach (var kind in kinds)
            {
                var icons = PlayerSettings.GetPlatformIcons(target, kind);
                if (icons == null || icons.Length == 0) continue;

                for (int i = 0; i < icons.Length; i++)
                {
                    if (icons[i].maxLayerCount >= 2)
                    {
                        icons[i].SetTextures(bgTex, fgTex);
                    }
                    else
                    {
                        icons[i].SetTextures(mainTex);
                    }
                }

                PlayerSettings.SetPlatformIcons(target, kind, icons);
            }
        }
    }
}
