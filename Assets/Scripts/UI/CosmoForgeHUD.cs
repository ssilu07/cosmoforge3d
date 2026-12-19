// ============================================================================
// CosmoForge: Runtime Cosmic HUD Builder & Controller (MonoBehaviour)
// Builds a responsive, touch-friendly mobile UI for Android & Editor.
// ============================================================================

namespace CosmoForge.UI
{
    using System;
    using System.Collections.Generic;
    using UnityEngine;
    using UnityEngine.UI;
    using CosmoForge.Core;
    using CosmoForge.Celestial.Data;
    using CosmoForge.Puzzles.Core;
    using CosmoForge.UI.Workbench;
    using CosmoForge.UI.Telemetry;
    using CosmoForge.UI.Input;

    /// <summary>
    /// Builds and drives the live Cosmic HUD: mode switcher, time-warp dock,
    /// celestial body slingshot drawer, telemetry card, and orbital puzzle banner.
    /// </summary>
    public class CosmoForgeHUD : MonoBehaviour
    {
        [Header("Core References")]
        [SerializeField] private CosmoForgeApp app;
        [SerializeField] private WorkbenchController workbench;
        [SerializeField] private TouchGestureHandler touchHandler;
        [SerializeField] private SlingshotController slingshot;
        [SerializeField] private TelemetryInspector telemetryInspector;
        [SerializeField] private PuzzleEngine puzzleEngine;

        [Header("Shader Preservation (Android Stripper Guard)")]
        [SerializeField] private Material[] preservedMaterials;

        private Font _font;
        private Text _statusLabel;
        private Text _launchToggleLabel;
        private Image _launchToggleBg;

        private GameObject _telemetryCard;
        private GameObject _telemetryBody;
        private bool _telemetryCollapsed = false;

        private GameObject _puzzleBanner;
        private Text _puzzleTitleText;
        private Text _puzzleDescText;
        private Text _puzzleStatusText;

        private readonly Dictionary<WorkbenchMode, Image> _modeButtons = new Dictionary<WorkbenchMode, Image>();
        private readonly List<(Button btn, Image bg, BodyType type, double mass, double radius, string label)> _presetEntries
            = new List<(Button, Image, BodyType, double, double, string)>();

        private static readonly Color BgDark = new Color(0.05f, 0.08f, 0.16f, 0.86f);
        private static readonly Color BgCard = new Color(0.08f, 0.12f, 0.22f, 0.90f);
        private static readonly Color AccentCyan = new Color(0.0f, 0.85f, 1.0f, 1.0f);
        private static readonly Color AccentPurple = new Color(0.55f, 0.36f, 0.96f, 1.0f);
        private static readonly Color BtnIdle = new Color(0.14f, 0.19f, 0.32f, 0.95f);
        private static readonly Color TextPrimary = new Color(0.94f, 0.97f, 1.0f, 1.0f);
        private static readonly Color TextMuted = new Color(0.65f, 0.74f, 0.88f, 1.0f);

        private void Awake()
        {
            if (app == null) app = FindFirstObjectByType<CosmoForgeApp>();
            if (workbench == null) workbench = FindFirstObjectByType<WorkbenchController>();
            if (touchHandler == null) touchHandler = FindFirstObjectByType<TouchGestureHandler>();
            if (slingshot == null) slingshot = FindFirstObjectByType<SlingshotController>();
            if (telemetryInspector == null) telemetryInspector = FindFirstObjectByType<TelemetryInspector>();
            if (puzzleEngine == null) puzzleEngine = FindFirstObjectByType<PuzzleEngine>();

            _font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (_font == null) _font = Resources.GetBuiltinResource<Font>("Arial.ttf");

            BuildHUD();
        }

        private void OnEnable()
        {
            if (workbench != null) workbench.OnModeChanged += HandleModeChanged;
            if (puzzleEngine != null)
            {
                puzzleEngine.OnMissionLoaded += HandleMissionLoaded;
                puzzleEngine.OnEvaluationTick += HandlePuzzleTick;
            }
        }

        private void OnDisable()
        {
            if (workbench != null) workbench.OnModeChanged -= HandleModeChanged;
            if (puzzleEngine != null)
            {
                puzzleEngine.OnMissionLoaded -= HandleMissionLoaded;
                puzzleEngine.OnEvaluationTick -= HandlePuzzleTick;
            }
        }

        private void Start()
        {
            RefreshModeVisuals();
            RefreshTimeLabel();
            RefreshLaunchModeVisuals();
        }

        private void BuildHUD()
        {
            BuildTopBar();
            BuildTelemetryCard();
            BuildPuzzleBanner();
            BuildBottomDock();
        }

        private void BuildTopBar()
        {
            var topBar = CreatePanel("TopBar", transform, BgDark);
            var rt = topBar.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0f, 1f);
            rt.anchorMax = new Vector2(1f, 1f);
            rt.pivot = new Vector2(0.5f, 1f);
            rt.sizeDelta = new Vector2(0f, 120f);
            rt.anchoredPosition = Vector2.zero;

            var layout = topBar.AddComponent<HorizontalLayoutGroup>();
            layout.padding = new RectOffset(18, 18, 18, 18);
            layout.spacing = 12f;
            layout.childAlignment = TextAnchor.MiddleLeft;
            layout.childControlWidth = false;
            layout.childControlHeight = true;
            layout.childForceExpandWidth = false;

            var title = CreateText("Title", topBar.transform, "COSMOFORGE", 28, FontStyle.Bold, AccentCyan);
            AddLayoutElement(title.gameObject, 220f, 64f);

            AddModeButton(topBar.transform, "Solar System", WorkbenchMode.SolarSystemPreset, 185f);
            AddModeButton(topBar.transform, "Sandbox", WorkbenchMode.FreeSandbox, 150f);
            AddModeButton(topBar.transform, "Puzzles", WorkbenchMode.OrbitalPuzzles, 145f);

            var launchBtn = CreateButton("LaunchModeBtn", topBar.transform, "Mode: Pan", BtnIdle, 185f, () =>
            {
                if (touchHandler != null)
                {
                    touchHandler.IsLaunchMode = !touchHandler.IsLaunchMode;
                    RefreshLaunchModeVisuals();
                }
            });
            _launchToggleBg = launchBtn.GetComponent<Image>();
            _launchToggleLabel = launchBtn.GetComponentInChildren<Text>();

            CreateButton("ResetBtn", topBar.transform, "Reset", new Color(0.55f, 0.18f, 0.24f, 0.95f), 115f, () =>
            {
                if (workbench != null && app != null && app.World != null)
                {
                    workbench.SwitchMode(workbench.ActiveMode, app.World.Bodies);
                }
            });
        }

        private void AddModeButton(Transform parent, string label, WorkbenchMode mode, float width)
        {
            var btn = CreateButton($"Mode_{mode}", parent, label, BtnIdle, width, () =>
            {
                if (workbench != null && app != null && app.World != null)
                {
                    workbench.SwitchMode(mode, app.World.Bodies);
                }
            });
            _modeButtons[mode] = btn.GetComponent<Image>();
        }

        private void BuildTelemetryCard()
        {
            _telemetryCard = CreatePanel("TelemetryCard", transform, BgCard);
            var rt = _telemetryCard.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(1f, 1f);
            rt.anchorMax = new Vector2(1f, 1f);
            rt.pivot = new Vector2(1f, 1f);
            rt.sizeDelta = new Vector2(340f, 390f);
            rt.anchoredPosition = new Vector2(-18f, -138f);

            var vLayout = _telemetryCard.AddComponent<VerticalLayoutGroup>();
            vLayout.padding = new RectOffset(16, 16, 14, 14);
            vLayout.spacing = 6f;
            vLayout.childControlWidth = true;
            vLayout.childControlHeight = false;

            // Header row with collapse toggle
            var headerRow = new GameObject("HeaderRow", typeof(RectTransform));
            headerRow.transform.SetParent(_telemetryCard.transform, false);
            AddLayoutElement(headerRow, 300f, 38f);
            var hLayout = headerRow.AddComponent<HorizontalLayoutGroup>();
            hLayout.childControlWidth = true;
            hLayout.childControlHeight = true;

            var hdr = CreateText("Header", headerRow.transform, "TELEMETRY", 20, FontStyle.Bold, AccentCyan);
            var toggleBtn = CreateButton("CollapseBtn", headerRow.transform, "—", BtnIdle, 56f, () =>
            {
                _telemetryCollapsed = !_telemetryCollapsed;
                if (_telemetryBody != null) _telemetryBody.SetActive(!_telemetryCollapsed);
                rt.sizeDelta = new Vector2(340f, _telemetryCollapsed ? 68f : 390f);
            });
            AddLayoutElement(toggleBtn.gameObject, 56f, 36f);

            _telemetryBody = new GameObject("TelemetryBody", typeof(RectTransform));
            _telemetryBody.transform.SetParent(_telemetryCard.transform, false);
            var bodyLayout = _telemetryBody.AddComponent<VerticalLayoutGroup>();
            bodyLayout.spacing = 5f;
            bodyLayout.childControlWidth = true;
            bodyLayout.childControlHeight = false;

            Text nameT = AddTelemetryRow(_telemetryBody.transform, "Body");
            Text typeT = AddTelemetryRow(_telemetryBody.transform, "Type");
            Text massT = AddTelemetryRow(_telemetryBody.transform, "Mass");
            Text radT = AddTelemetryRow(_telemetryBody.transform, "Radius");
            Text velT = AddTelemetryRow(_telemetryBody.transform, "Velocity");
            Text perT = AddTelemetryRow(_telemetryBody.transform, "Period");
            Text eccT = AddTelemetryRow(_telemetryBody.transform, "Eccentricity");
            Text smaT = AddTelemetryRow(_telemetryBody.transform, "Semi-Major");
            Text tempT = AddTelemetryRow(_telemetryBody.transform, "Temp");

            if (telemetryInspector != null)
            {
                telemetryInspector.BindTextFields(nameT, typeT, massT, radT, velT, perT, eccT, smaT, tempT);
            }
        }

        private Text AddTelemetryRow(Transform parent, string label)
        {
            var row = new GameObject($"Row_{label}", typeof(RectTransform));
            row.transform.SetParent(parent, false);
            AddLayoutElement(row, 300f, 28f);
            var h = row.AddComponent<HorizontalLayoutGroup>();
            h.childControlWidth = true;
            h.childControlHeight = true;

            var lbl = CreateText("Label", row.transform, label, 18, FontStyle.Normal, TextMuted);
            lbl.alignment = TextAnchor.MiddleLeft;
            var val = CreateText("Value", row.transform, "—", 18, FontStyle.Bold, TextPrimary);
            val.alignment = TextAnchor.MiddleRight;
            return val;
        }

        private void BuildPuzzleBanner()
        {
            _puzzleBanner = CreatePanel("PuzzleBanner", transform, BgCard);
            var rt = _puzzleBanner.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0f, 1f);
            rt.anchorMax = new Vector2(0f, 1f);
            rt.pivot = new Vector2(0f, 1f);
            rt.sizeDelta = new Vector2(460f, 210f);
            rt.anchoredPosition = new Vector2(18f, -138f);

            var v = _puzzleBanner.AddComponent<VerticalLayoutGroup>();
            v.padding = new RectOffset(16, 16, 14, 14);
            v.spacing = 8f;
            v.childControlWidth = true;
            v.childControlHeight = false;

            _puzzleTitleText = CreateText("MissionTitle", _puzzleBanner.transform, "Mission", 22, FontStyle.Bold, AccentCyan);
            AddLayoutElement(_puzzleTitleText.gameObject, 420f, 30f);

            _puzzleDescText = CreateText("MissionDesc", _puzzleBanner.transform, "", 17, FontStyle.Normal, TextPrimary);
            AddLayoutElement(_puzzleDescText.gameObject, 420f, 56f);

            _puzzleStatusText = CreateText("MissionStatus", _puzzleBanner.transform, "Ready", 18, FontStyle.Bold, new Color(1f, 0.85f, 0.35f, 1f));
            AddLayoutElement(_puzzleStatusText.gameObject, 420f, 32f);

            var navRow = new GameObject("MissionNav", typeof(RectTransform));
            navRow.transform.SetParent(_puzzleBanner.transform, false);
            AddLayoutElement(navRow, 420f, 44f);
            var h = navRow.AddComponent<HorizontalLayoutGroup>();
            h.spacing = 10f;
            h.childControlWidth = false;
            h.childControlHeight = true;

            CreateButton("PrevMission", navRow.transform, "< Prev", BtnIdle, 120f, () =>
            {
                if (puzzleEngine != null && puzzleEngine.Missions.Count > 0)
                {
                    int idx = (puzzleEngine.ActiveMissionIndex - 1 + puzzleEngine.Missions.Count) % puzzleEngine.Missions.Count;
                    puzzleEngine.LoadMission(idx);
                }
            });
            CreateButton("NextMission", navRow.transform, "Next >", BtnIdle, 120f, () =>
            {
                if (puzzleEngine != null && puzzleEngine.Missions.Count > 0)
                {
                    int idx = (puzzleEngine.ActiveMissionIndex + 1) % puzzleEngine.Missions.Count;
                    puzzleEngine.LoadMission(idx);
                }
            });

            _puzzleBanner.SetActive(false);
        }

        private void BuildBottomDock()
        {
            var dock = CreatePanel("BottomDock", transform, BgDark);
            var rt = dock.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0f, 0f);
            rt.anchorMax = new Vector2(1f, 0f);
            rt.pivot = new Vector2(0.5f, 0f);
            rt.sizeDelta = new Vector2(0f, 210f);
            rt.anchoredPosition = Vector2.zero;

            var v = dock.AddComponent<VerticalLayoutGroup>();
            v.padding = new RectOffset(18, 18, 12, 14);
            v.spacing = 12f;
            v.childControlWidth = true;
            v.childControlHeight = false;

            // Row 1: Body Placement Presets
            var bodyRow = new GameObject("BodyCatalogRow", typeof(RectTransform));
            bodyRow.transform.SetParent(dock.transform, false);
            AddLayoutElement(bodyRow, 1000f, 76f);
            var h1 = bodyRow.AddComponent<HorizontalLayoutGroup>();
            h1.spacing = 10f;
            h1.childAlignment = TextAnchor.MiddleLeft;
            h1.childControlWidth = false;
            h1.childControlHeight = true;

            AddPresetButton(bodyRow.transform, "Probe", BodyType.AsteroidProbe, 0.001, 0.5, 110f);
            AddPresetButton(bodyRow.transform, "Moon", BodyType.Moon, 0.012, 0.7, 110f);
            AddPresetButton(bodyRow.transform, "Earth", BodyType.Terrestrial, 1.0, 1.5, 110f);
            AddPresetButton(bodyRow.transform, "Gas Giant", BodyType.GasGiant, 318.0, 4.0, 145f);
            AddPresetButton(bodyRow.transform, "Star", BodyType.Star, 5000.0, 9.0, 105f);
            AddPresetButton(bodyRow.transform, "Pulsar", BodyType.Pulsar, 1800.0, 2.0, 120f);
            AddPresetButton(bodyRow.transform, "Black Hole", BodyType.BlackHole, 50000.0, 4.0, 155f);

            // Row 2: Time Controls
            var timeRow = new GameObject("TimeControlRow", typeof(RectTransform));
            timeRow.transform.SetParent(dock.transform, false);
            AddLayoutElement(timeRow, 1000f, 76f);
            var h2 = timeRow.AddComponent<HorizontalLayoutGroup>();
            h2.spacing = 10f;
            h2.childAlignment = TextAnchor.MiddleLeft;
            h2.childControlWidth = false;
            h2.childControlHeight = true;

            CreateButton("PauseBtn", timeRow.transform, "Play / Pause", AccentPurple, 170f, () =>
            {
                if (workbench != null)
                {
                    workbench.IsPaused = !workbench.IsPaused;
                    if (!workbench.IsPaused && workbench.TimeScale == 0.0) workbench.TimeScale = 1.0;
                    RefreshTimeLabel();
                }
            });

            AddTimeScaleButton(timeRow.transform, "0.5x", 0.5);
            AddTimeScaleButton(timeRow.transform, "1x", 1.0);
            AddTimeScaleButton(timeRow.transform, "5x", 5.0);
            AddTimeScaleButton(timeRow.transform, "20x", 20.0);

            _statusLabel = CreateText("TimeStatus", timeRow.transform, "1.0x | Running", 20, FontStyle.Bold, AccentCyan);
            AddLayoutElement(_statusLabel.gameObject, 280f, 64f);
        }

        private void AddPresetButton(Transform parent, string label, BodyType type, double mass, double radius, float width)
        {
            var btn = CreateButton($"Preset_{label}", parent, label, BtnIdle, width, () =>
            {
                if (slingshot != null) slingshot.SetPendingBody(type, mass, radius);
                if (touchHandler != null)
                {
                    touchHandler.IsLaunchMode = true;
                    RefreshLaunchModeVisuals();
                }
                HighlightPreset(label);
            });
            _presetEntries.Add((btn, btn.GetComponent<Image>(), type, mass, radius, label));
        }

        private void AddTimeScaleButton(Transform parent, string label, double scale)
        {
            CreateButton($"Time_{label}", parent, label, BtnIdle, 95f, () =>
            {
                if (workbench != null)
                {
                    workbench.IsPaused = false;
                    workbench.TimeScale = scale;
                    RefreshTimeLabel();
                }
            });
        }

        private void HighlightPreset(string activeLabel)
        {
            for (int i = 0; i < _presetEntries.Count; i++)
            {
                _presetEntries[i].bg.color = _presetEntries[i].label == activeLabel ? AccentPurple : BtnIdle;
            }
        }

        private void HandleModeChanged(WorkbenchMode mode)
        {
            RefreshModeVisuals();
            RefreshTimeLabel();
            if (_puzzleBanner != null)
            {
                _puzzleBanner.SetActive(mode == WorkbenchMode.OrbitalPuzzles);
            }
        }

        private void HandleMissionLoaded(IPuzzleMission mission)
        {
            if (mission == null) return;
            if (_puzzleTitleText != null) _puzzleTitleText.text = mission.DisplayTitle;
            if (_puzzleDescText != null) _puzzleDescText.text = mission.Description;
            if (_puzzleStatusText != null) _puzzleStatusText.text = "Tap Launch or Pan to begin!";
        }

        private void HandlePuzzleTick(PuzzleEvaluationResult res)
        {
            if (_puzzleStatusText != null && !string.IsNullOrEmpty(res.FeedbackMessage))
            {
                _puzzleStatusText.text = res.FeedbackMessage;
            }
        }

        private void RefreshModeVisuals()
        {
            if (workbench == null) return;
            foreach (var kv in _modeButtons)
            {
                kv.Value.color = kv.Key == workbench.ActiveMode ? AccentCyan : BtnIdle;
                var txt = kv.Value.GetComponentInChildren<Text>();
                if (txt != null) txt.color = kv.Key == workbench.ActiveMode ? Color.black : TextPrimary;
            }
        }

        private void RefreshTimeLabel()
        {
            if (_statusLabel == null || workbench == null) return;
            string state = workbench.IsPaused || workbench.TimeScale == 0.0 ? "Paused" : "Running";
            _statusLabel.text = $"{workbench.TimeScale:0.#}x | {state}";
        }

        private void RefreshLaunchModeVisuals()
        {
            if (_launchToggleLabel == null || _launchToggleBg == null || touchHandler == null) return;
            bool launch = touchHandler.IsLaunchMode;
            _launchToggleLabel.text = launch ? "Mode: Launch" : "Mode: Pan";
            _launchToggleBg.color = launch ? new Color(0.12f, 0.58f, 0.42f, 0.98f) : BtnIdle;
        }

        private GameObject CreatePanel(string objName, Transform parent, Color bg)
        {
            var go = new GameObject(objName, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            go.GetComponent<Image>().color = bg;
            return go;
        }

        private Text CreateText(string objName, Transform parent, string content, int fontSize, FontStyle style, Color col)
        {
            var go = new GameObject(objName, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent, false);
            var t = go.GetComponent<Text>();
            t.font = _font;
            t.text = content;
            t.fontSize = fontSize;
            t.fontStyle = style;
            t.color = col;
            t.alignment = TextAnchor.MiddleLeft;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            return t;
        }

        private Button CreateButton(string objName, Transform parent, string label, Color bg, float width, UnityEngine.Events.UnityAction onClick)
        {
            var go = new GameObject(objName, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            AddLayoutElement(go, width, 64f);
            go.GetComponent<Image>().color = bg;

            var btn = go.GetComponent<Button>();
            btn.onClick.AddListener(onClick);

            var txt = CreateText("Label", go.transform, label, 20, FontStyle.Bold, TextPrimary);
            txt.alignment = TextAnchor.MiddleCenter;
            var trt = txt.GetComponent<RectTransform>();
            trt.anchorMin = Vector2.zero;
            trt.anchorMax = Vector2.one;
            trt.offsetMin = new Vector2(6f, 2f);
            trt.offsetMax = new Vector2(-6f, -2f);
            return btn;
        }

        private static void AddLayoutElement(GameObject go, float minWidth, float minHeight)
        {
            var le = go.AddComponent<LayoutElement>();
            le.minWidth = minWidth;
            le.preferredWidth = minWidth;
            le.minHeight = minHeight;
            le.preferredHeight = minHeight;
        }
    }
}
