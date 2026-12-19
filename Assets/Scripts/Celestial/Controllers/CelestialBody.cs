// ============================================================================
// CosmoForge: Celestial Body 3D Controller (MonoBehaviour)
// Conforms to PROJECT.md § Architecture & Requirement F07
// ============================================================================

namespace CosmoForge.Celestial.Controllers
{
    using System;
    using System.Collections.Generic;
    using UnityEngine;
    using CosmoForge.Core.Math;
    using CosmoForge.Core.Performance;
    using CosmoForge.Celestial.Data;

    /// <summary>
    /// Controls the 3D visual representation, thermal equilibrium calculations,
    /// and orbital trail of a celestial body in the Unity scene.
    /// </summary>
    public class CelestialBody : MonoBehaviour
    {
        [Header("State Binding")]
        [SerializeField] private CelestialBodyState state;

        [Header("Rendering Components")]
        [SerializeField] private MeshRenderer meshRenderer;
        [SerializeField] private TrailRenderer trailRenderer;
        [SerializeField] private Material bodyMaterial;

        [Header("Atmosphere & Thermodynamics")]
        [Range(0.0f, 1.0f)]
        [SerializeField] private float albedo = 0.30f; // Earth default albedo
        [SerializeField] private double solarLuminosityWatts = 3.828e26;
        [SerializeField] private Color atmosphereColor = new Color(0.2f, 0.5f, 1.0f, 0.8f);

        private const double StefanBoltzmannConstant = 5.670374419e-8;
        private static readonly int SurfaceTempProp = Shader.PropertyToID("_SurfaceTemperature");
        private static readonly int AtmosphereColorProp = Shader.PropertyToID("_AtmosphereColor");

        public CelestialBodyState State
        {
            get => state;
            set
            {
                state = value;
                SyncTransform();
            }
        }

        private void Awake()
        {
            if (meshRenderer == null) meshRenderer = GetComponent<MeshRenderer>();
            if (trailRenderer == null) trailRenderer = GetComponent<TrailRenderer>();
            if (state == null)
            {
                state = new CelestialBodyState(GetHashCode(), name, BodyType.Terrestrial, 1.0, 1.0, Vector3d.zero, Vector3d.zero);
            }
        }

        private void Start()
        {
            SyncTransform();
        }

        public void Initialize(CelestialBodyState bodyState)
        {
            state = bodyState;
            name = bodyState.Name;
            EnsureVisualMaterial();
            EnsureTrailRenderer();
            SyncTransform();
        }

        private void EnsureVisualMaterial()
        {
            if (meshRenderer == null) meshRenderer = GetComponent<MeshRenderer>();
            if (meshRenderer == null) return;

            if (bodyMaterial != null)
            {
                meshRenderer.material = bodyMaterial;
                return;
            }

            BodyType type = state != null ? state.Type : BodyType.Terrestrial;
            string bodyName = state != null && !string.IsNullOrEmpty(state.Name) ? state.Name : string.Empty;

            Shader shader = null;
            if (type == BodyType.Terrestrial)
            {
                shader = Shader.Find("CosmoForge/AtmosphericScattering");
            }
            else if (type == BodyType.GasGiant)
            {
                shader = Shader.Find("CosmoForge/GasGiantBands");
            }
            else if (type == BodyType.Star || type == BodyType.Pulsar || type == BodyType.BlackHole)
            {
                shader = Shader.Find("Universal Render Pipeline/Unlit");
            }

            if (shader == null) shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Universal Render Pipeline/Unlit");
            if (shader == null) return;

            Material mat = new Material(shader);
            Color baseCol = ResolveBodyColor(type, bodyName);
            Color rimCol = ResolveAtmosphereColor(type, bodyName);
            atmosphereColor = rimCol;

            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", baseCol);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", baseCol);
            if (mat.HasProperty("_AtmosphereColor")) mat.SetColor("_AtmosphereColor", rimCol);

            if (type == BodyType.GasGiant)
            {
                if (mat.HasProperty("_BandColorA")) mat.SetColor("_BandColorA", baseCol);
                if (mat.HasProperty("_BandColorB")) mat.SetColor("_BandColorB", baseCol * 0.7f);
            }

            meshRenderer.material = mat;
        }

        private void EnsureTrailRenderer()
        {
            if (state == null || state.Type == BodyType.Star || state.Type == BodyType.BlackHole) return;

            if (trailRenderer == null) trailRenderer = GetComponent<TrailRenderer>();
            if (trailRenderer == null) trailRenderer = gameObject.AddComponent<TrailRenderer>();

            trailRenderer.time = 8.0f;
            trailRenderer.startWidth = Mathf.Max(0.15f, (float)state.Radius * 0.35f);
            trailRenderer.endWidth = 0.02f;
            trailRenderer.minVertexDistance = 0.5f;

            Shader unlit = Shader.Find("Universal Render Pipeline/Unlit");
            if (unlit != null)
            {
                Material trailMat = new Material(unlit);
                Color trailCol = ResolveBodyColor(state.Type, state.Name);
                trailCol.a = 0.65f;
                if (trailMat.HasProperty("_BaseColor")) trailMat.SetColor("_BaseColor", trailCol);
                if (trailMat.HasProperty("_Color")) trailMat.SetColor("_Color", trailCol);
                trailRenderer.material = trailMat;
            }
        }

        private static Color ResolveBodyColor(BodyType type, string bodyName)
        {
            if (bodyName == "Sun") return new Color(1.0f, 0.85f, 0.35f, 1.0f);
            if (bodyName == "Mercury") return new Color(0.62f, 0.60f, 0.58f, 1.0f);
            if (bodyName == "Venus") return new Color(0.92f, 0.78f, 0.48f, 1.0f);
            if (bodyName == "Earth") return new Color(0.18f, 0.48f, 0.88f, 1.0f);
            if (bodyName == "Moon") return new Color(0.78f, 0.80f, 0.84f, 1.0f);
            if (bodyName == "Mars") return new Color(0.84f, 0.38f, 0.22f, 1.0f);
            if (bodyName == "Jupiter") return new Color(0.86f, 0.66f, 0.46f, 1.0f);
            if (bodyName == "Saturn") return new Color(0.90f, 0.80f, 0.54f, 1.0f);

            switch (type)
            {
                case BodyType.Star: return new Color(1.0f, 0.86f, 0.42f, 1.0f);
                case BodyType.GasGiant: return new Color(0.85f, 0.65f, 0.45f, 1.0f);
                case BodyType.Moon: return new Color(0.75f, 0.77f, 0.82f, 1.0f);
                case BodyType.AsteroidProbe: return new Color(0.65f, 0.68f, 0.72f, 1.0f);
                case BodyType.Pulsar: return new Color(0.0f, 0.94f, 1.0f, 1.0f);
                case BodyType.BlackHole: return new Color(0.02f, 0.02f, 0.04f, 1.0f);
                default: return new Color(0.25f, 0.55f, 0.90f, 1.0f);
            }
        }

        private static Color ResolveAtmosphereColor(BodyType type, string bodyName)
        {
            if (bodyName == "Mars") return new Color(0.95f, 0.50f, 0.30f, 0.7f);
            if (bodyName == "Venus") return new Color(1.0f, 0.85f, 0.50f, 0.8f);
            if (type == BodyType.Moon || type == BodyType.AsteroidProbe) return new Color(0.5f, 0.5f, 0.55f, 0.2f);
            return new Color(0.35f, 0.75f, 1.0f, 0.85f);
        }

        public void SyncTransform()
        {
            if (state == null) return;

            Vector3d localPos = state.Position - FloatingOrigin.CurrentOrigin;
            transform.position = localPos.ToVector3();

            float visualRadius = (float)Math.Max(0.1, state.Radius);
            transform.localScale = new Vector3(visualRadius * 2f, visualRadius * 2f, visualRadius * 2f);
        }

        /// <summary>
        /// Calculates surface temperature via blackbody radiation equilibrium
        /// summing radiant flux across all active host stars in the system:
        /// T = [ sum_i (L_i * (1 - A) / (16 * pi * sigma * d_i^2)) ]^(1/4)
        /// </summary>
        public double UpdateThermodynamics(IList<CelestialBodyState> allBodies)
        {
            if (state == null || state.Type == BodyType.Star || state.Type == BodyType.Pulsar || state.Type == BodyType.BlackHole)
            {
                return state != null ? state.SurfaceTemperature : 0.0;
            }

            double totalFlux = 0.0;
            if (allBodies != null)
            {
                for (int i = 0; i < allBodies.Count; i++)
                {
                    var other = allBodies[i];
                    if (other == null || other.IsDestroyed || (other.Type != BodyType.Star && other.Type != BodyType.Pulsar))
                    {
                        continue;
                    }

                    double d = (state.Position - other.Position).magnitude;
                    if (d < 1e-3) d = 1e-3;

                    // Stellar luminosity scaling: L proportional to M^3.5
                    double lumScale = Math.Pow(Math.Max(0.1, other.Mass / 1000.0), 3.5);
                    double starLuminosity = solarLuminosityWatts * lumScale;

                    double flux = (starLuminosity * (1.0 - albedo)) / (16.0 * Math.PI * StefanBoltzmannConstant * d * d);
                    totalFlux += flux;
                }
            }

            // Minimum deep-space cosmic background temperature is 2.725 K
            double temp = totalFlux > 0.0 ? Math.Pow(totalFlux, 0.25) : 2.725;
            state.SurfaceTemperature = temp;

            if (meshRenderer != null && meshRenderer.material != null)
            {
                meshRenderer.material.SetFloat(SurfaceTempProp, (float)temp);
                meshRenderer.material.SetColor(AtmosphereColorProp, atmosphereColor);
            }

            return temp;
        }

        public void ClearTrail()
        {
            if (trailRenderer != null)
            {
                trailRenderer.Clear();
            }
        }
    }
}
