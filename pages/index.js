const renderLoopSnippet = `// Vulkan-style render loop pseudocode
while (!windowShouldClose()) {
    pollWindowEvents();

    uint32_t imageIndex = swapchain.acquireNextImage();
    commandBuffers[imageIndex].begin();

    recordGeometryPass(commandBuffers[imageIndex], frameData);
    recordLightingPass(commandBuffers[imageIndex], frameData);
    recordPostProcessing(commandBuffers[imageIndex], frameData);

    commandBuffers[imageIndex].end();
    graphicsQueue.submit(commandBuffers[imageIndex], frameSync[imageIndex]);
    presentQueue.present(imageIndex, frameSync[imageIndex]);
}`;

const ecsSnippet = `struct TransformComponent {
    alignas(16) glm::vec3 position;
    alignas(16) glm::quat rotation;
    alignas(16) glm::vec3 scale;
};

struct PhysicsComponent {
    uint32_t bodyHandle;
    glm::vec3 linearVelocity;
    glm::vec3 angularVelocity;
    float mass;
};

void PhysicsSystem::update(const float dt) {
    auto view = registry.view<TransformComponent, PhysicsComponent>();
    auto &soaPositions = view.column<TransformComponent>().positions;
    auto &soaVelocities = view.column<PhysicsComponent>().linearVelocities;

    for (size_t i = 0; i < view.size(); ++i) {
        soaPositions[i] += soaVelocities[i] * dt;
        bulletWorld.syncTransform(view.entity(i), soaPositions[i]);
    }
}`;

const aiSnippet = `Path Navigator::computePath(NodeID start, NodeID goal) {
    return aStar.search(navmeshGraph, start, goal,
        [&](NodeID node) { return navmeshGraph.position(node); },
        [&](NodeID node, NodeID neighbor) {
            return (navmeshGraph.position(node) - navmeshGraph.position(neighbor)).length();
        },
        [&](NodeID node) {
            return (navmeshGraph.position(node) - navmeshGraph.position(goal)).length();
        });
}

glm::vec3 Steering::blend(const AgentContext &ctx) {
    glm::vec3 force = glm::vec3(0.0f);
    force += ctx.weights.seek * seek(ctx);
    force += ctx.weights.avoid * obstacleAvoidance(ctx);
    force += ctx.weights.align * alignment(ctx);
    return glm::clamp(force, -ctx.maxForce, ctx.maxForce);
}`;

const streamingSnippet = `void WorldStreamer::update(const glm::vec3 &playerPos) {
    TileCoord center = quantizeToTile(playerPos);
    updatePriorityQueue(center);

    while (!loadQueue.empty() && canAllocateBudget()) {
        auto tile = loadQueue.pop();
        if (!tile->isLoaded()) {
            asyncIO.enqueue([=]{ loadTile(tile); });
        }
    }

    for (auto &tile : loadedTiles) {
        if (shouldUnload(tile, center)) {
            scheduleUnload(tile);
        }
    }
}`;

export default function Home() {
  return (
    <main>
      <div className="hero">
        <h1>Project Atlas: GTA-Style Open World Technical Design</h1>
        <p>
          Comprehensive blueprint for building a high-performance, large-scale open world
          action game from first principles using low-level rendering, physics, and audio APIs.
        </p>
      </div>

      <section id="language-selection">
        <h2>1. Language Selection</h2>
        <div className="card">
          <p>
            <strong>Primary Language:</strong> <em>C++20</em>. The choice is driven by deterministic
            control over memory layout, wide ecosystem support for low-level graphics APIs (Vulkan, DirectX 12, Metal via MoltenVK),
            mature bindings to Bullet Physics and OpenAL, and availability of battle-tested middleware.
            C++20&apos;s improved constexpr, modules, and coroutines facilitate engine-scale architecture while
            maintaining ABI compatibility with platform SDKs.
          </p>
          <p>
            <strong>Secondary Language:</strong> <em>Rust</em> modules for tooling that benefit from strict
            safety guarantees—particularly the asset pipeline and shader compiler—integrated via FFI.
          </p>
          <p>
            <strong>Scripting Language:</strong> <em>Lua 5.4</em> embedded for mission logic and gameplay systems due
            to its minimal footprint, hot-reload support, and metaprogramming flexibility.
          </p>
          <p>
            <strong>Tooling Languages:</strong> Rust for command-line tools (asset packer, shader compiler),
            and C++ with ImGui for in-engine editors. Python is reserved exclusively for offline data prep
            pipelines where rapid iteration outweighs runtime constraints.
          </p>
        </div>
      </section>

      <section id="graphics-pipeline">
        <h2>2. Graphics Pipeline</h2>
        <div className="card">
          <h3>Rendering Architecture</h3>
          <p>
            Deferred clustered shading pipeline with PBR materials. Geometry pass writes G-buffer
            (albedo, normal, roughness/metalness, motion vectors) into MRT; clustered light culling
            partitions view frustum into 3D tiles for efficient many-light rendering.
          </p>
          <h3>Shader Stack</h3>
          <ul>
            <li>Vulkan backend: GLSL 460 compiled to SPIR-V using glslang.</li>
            <li>DirectX 12 backend: HLSL compiled via DXC targeting Shader Model 6.5.</li>
            <li>GL backend (fallback): GLSL 450 with driver-specific optimizations.</li>
          </ul>
          <h3>Lighting &amp; Effects</h3>
          <ul>
            <li>Image-based lighting with prefiltered environment maps (GGX) and dynamic reflection probes.</li>
            <li>Screen-space global illumination approximation (SSGI) blended with baked irradiance volumes.</li>
            <li>Ambient occlusion: GTAO (Ground-Truth Ambient Occlusion) with temporal accumulation.</li>
          </ul>
          <h3>Shadows</h3>
          <ul>
            <li>Cascaded shadow maps (4 cascades) for sun/sky light with temporal stabilization and PCF.</li>
            <li>Local lights use shadow atlases (atlas partitioned per light type) with EVSM filtering.</li>
          </ul>
          <h3>Visibility &amp; LOD</h3>
          <ul>
            <li>Hierarchical Z-buffer (Hi-Z) for occlusion culling; GPU-driven culling via indirect draws.</li>
            <li>Frustum culling executed on CPU job system feeding GPU instance buffers.</li>
            <li>LOD management: 4 levels per asset, screen-space error metric, GPU hardware instancing for crowd props.</li>
          </ul>
          <h3>Asset Pipeline</h3>
          <p>
            Assets authored in DCC tools exported as glTF 2.0. Custom importer performs mesh optimization
            (vertex cache optimization, UV atlas generation), builds material graphs, and encodes textures in
            BCn/ASTC formats. Asset database stores dependency graph enabling incremental builds.
          </p>
        </div>
      </section>

      <section id="ecs">
        <h2>3. Entity Component System</h2>
        <div className="card">
          <p>
            Data-oriented ECS built on structure-of-arrays (SoA) archetypes. Entities are 64-bit IDs, components
            stored in contiguous AoSoA blocks aligned to 64 bytes for SIMD-friendly iteration. Systems operate over
            views exposing raw pointers for cache-coherent traversal.
          </p>
          <h3>Core Components</h3>
          <div className="grid">
            <div className="card">
              <h3>Transform</h3>
              <p>Position (vec3), rotation (quat), scale (vec3) in SoA layout with padded SIMD lanes.</p>
            </div>
            <div className="card">
              <h3>Renderable</h3>
              <p>Mesh handle, material ID, LOD mask, skinning palette pointer.</p>
            </div>
            <div className="card">
              <h3>Physics</h3>
              <p>Rigid body handle, velocity vectors, collision layer bits.</p>
            </div>
            <div className="card">
              <h3>AI</h3>
              <p>Behavior tree state, blackboard pointer, nav agent descriptor.</p>
            </div>
            <div className="card">
              <h3>Audio Emitter</h3>
              <p>Sound asset ID, falloff curve, 3D spatialization parameters.</p>
            </div>
          </div>
          <h3>System Loop</h3>
          <p>
            Systems scheduled via job graph:
            <code>Input → AI → Physics → Animation → Rendering → Audio</code>.
            Command buffers serialize cross-system communication (e.g., physics generates transform updates
            consumed by rendering). Event queues decouple high-frequency messaging (collisions, triggers).
          </p>
          <pre>
            <code>{ecsSnippet}</code>
          </pre>
        </div>
      </section>

      <section id="world-streaming">
        <h2>4. World Streaming</h2>
        <div className="card">
          <p>
            Open world divided into 256m × 256m tiles grouped into streaming clusters (3×3 active grid).
            Tiles store static geometry, navmesh segments, AI spawn tables, and streaming metadata.
          </p>
          <h3>Streaming Strategy</h3>
          <ul>
            <li>Priority-based loader using player velocity, mission criticality, and camera look-ahead vectors.</li>
            <li>Background threads for IO (memory-mapped files) and decompression (Oodle or basisu for textures).</li>
            <li>Seamless blend across LOD rings: city supertiles (1024m) using impostors and heightfield proxies.</li>
          </ul>
          <h3>Data Structures</h3>
          <ul>
            <li>Spatial hash of active objects keyed by tile.</li>
            <li>Double-buffered tile state arrays for thread-safe updates.</li>
            <li>Bloom filters to quickly test asset residency.</li>
          </ul>
          <pre>
            <code>{streamingSnippet}</code>
          </pre>
        </div>
      </section>

      <section id="ai-system">
        <h2>5. AI System</h2>
        <div className="card">
          <h3>Navigation</h3>
          <p>
            Recast-based navmesh generation per tile with stitched borders. Dynamic obstacles handled
            through navmesh cutting and local avoidance (RVO2). Hierarchical pathfinding: coarse path on
            tile graph, fine path on detailed navmesh.
          </p>
          <h3>Behaviors</h3>
          <ul>
            <li>Steering behaviors: seek, arrive, wander, lane alignment, and pursuit/evasion for vehicles.</li>
            <li>Pedestrian state machines with crowd simulation (flocking + flow fields for crosswalks).</li>
            <li>Mission AI uses behavior trees with blackboard tasks and utility scores per objective.</li>
          </ul>
          <h3>Task Management</h3>
          <p>
            Central AI scheduler assigns tasks based on priority queues. Mission scripting integrates with
            Lua coroutines: tasks yield on async events (arrival, combat). Debugger visualizes nav paths,
            collision volumes, and behavior states.
          </p>
          <pre>
            <code>{aiSnippet}</code>
          </pre>
        </div>
      </section>

      <section id="physics-engine">
        <h2>6. Physics Engine</h2>
        <div className="card">
          <p>
            <strong>Engine Choice:</strong> Bullet Physics 3.x as baseline for rigid bodies, character
            controllers, and vehicles. Custom extensions for soft-body ragdolls and vehicle tuning.
            Modular design permits gradual replacement with bespoke solver if needed.
          </p>
          <h3>Collision Handling</h3>
          <ul>
            <li>Convex hulls for dynamic actors, triangle meshes for static world, heightfields for terrain.</li>
            <li>Continuous collision detection for vehicles and high-velocity projectiles.</li>
            <li>Layered collision masks to separate pedestrians, vehicles, props, and triggers.</li>
          </ul>
          <h3>Vehicle Dynamics</h3>
          <ul>
            <li>Pacejka tire model with per-wheel friction curves.</li>
            <li>Independent suspension with configurable damping and spring rates.</li>
            <li>Drivetrain simulation supporting manual/automatic gearboxes.</li>
          </ul>
          <h3>Ragdoll Physics</h3>
          <p>
            Articulated bodies driven by keyframed animation blending. Physics impostors simplified to
            capsule/box primitives; motorized joints manage get-up transitions.
          </p>
        </div>
      </section>

      <section id="audio-system">
        <h2>7. Audio System</h2>
        <div className="card">
          <p>
            OpenAL Soft backend with streaming buffers for large ambience tracks and localized 3D audio
            sources. Audio graph abstracts emitters, DSP effects, and routing to buses (music, SFX, VO).
          </p>
          <ul>
            <li>HRTF-based spatialization, distance attenuation using inverse-clamped curves.</li>
            <li>Environmental reverb zones tagged per tile; occlusion via raycasts against collision meshes.</li>
            <li>Audio asset pipeline converts to Ogg Vorbis/Opus with loop point metadata; streaming via ring buffers.</li>
          </ul>
        </div>
      </section>

      <section id="scripting-system">
        <h2>8. Scripting System</h2>
        <div className="card">
          <p>
            Lua embedded as shared library with custom allocator. Game exposes C API wrappers to Lua through
            sol2 bindings. Scripts can spawn entities, issue AI tasks, manipulate physics forces, and trigger VFX.
          </p>
          <h3>Runtime Features</h3>
          <ul>
            <li>Hot reloading: file watcher invalidates Lua chunks, preserving state via serialized blackboards.</li>
            <li>Debugger: socket-based remote inspector (Cerebro) for breakpoints, stack traces, live variables.</li>
            <li>Sandboxing: fine-grained permissions per mission package to prevent unauthorized system access.</li>
          </ul>
        </div>
      </section>

      <section id="networking">
        <h2>9. Networking Architecture (Optional)</h2>
        <div className="card">
          <p>
            Client–server model with authoritative server. Transport built on ENet (reliable UDP) enabling packet
            channels and sequencing. Snapshot interpolation and client-side prediction ensure responsive gameplay.
          </p>
          <ul>
            <li>State compression via bit-packing and delta encoding relative to last acknowledged frame.</li>
            <li>Lag compensation rewinds physics state within safe window (200 ms) for hit registration.</li>
            <li>Anti-cheat: server validates physics, mission scripts signed with public-key infrastructure.</li>
          </ul>
        </div>
      </section>

      <section id="tools-pipeline">
        <h2>10. Tools Pipeline</h2>
        <div className="card">
          <h3>Map Editor</h3>
          <p>
            In-engine editor built with ImGui docking. Supports spline roads, AI zones, trigger volumes,
            and vegetation painting. Data stored in binary chunk format: header, entity descriptors, component payloads.
          </p>
          <h3>Asset Packer</h3>
          <p>
            Rust CLI tool scanning source asset directories, generating dependency graph, compressing payloads
            using LZ4/BC7. Outputs bundle archives (.atlas) with manifest JSON for versioning.
          </p>
          <h3>Shader Compiler</h3>
          <p>
            Cross-compiles GLSL/HLSL to platform targets (SPIR-V, DXIL, Metal). Caching keyed by shader source hash
            and macro permutations. Includes reflection data for binding layouts exported as JSON.
          </p>
          <p>
            <strong>Data Formats:</strong> Maps (.world), assets (.atlas), shaders (.shc) storing IR, permutations, metadata.
          </p>
        </div>
      </section>

      <section id="performance">
        <h2>11. Performance Strategy</h2>
        <div className="card">
          <ul>
            <li>Job system employing work-stealing queues; tasks affinity-tagged for CPU core clusters.</li>
            <li>SIMD via ISPC for vector math hotspots (lighting, animation skinning) with fallback scalar paths.</li>
            <li>GPU instancing for traffic props and building variations using per-instance buffers.</li>
            <li>Texture and mesh compression (Basis Universal, meshopt) to minimize bandwidth.</li>
            <li>Frame budgeting telemetry with capture tools (RenderDoc, PIX) integrated into developer console.</li>
          </ul>
        </div>
      </section>

      <section id="vertical-slice">
        <h2>12. Vertical Slice</h2>
        <div className="card">
          <p>
            Target: single downtown block (~400m × 400m) featuring walkable sidewalks, drivable streets, and
            one introductory mission. Includes day/night cycle, basic weather variation, crowd system with 30 NPCs,
            vehicular traffic loop, and scripted mission with dialogue.
          </p>
          <ul>
            <li>Systems: Core rendering, physics, AI, audio, streaming with two LOD tiers.</li>
            <li>Assets: 5 building kits, 4 vehicle classes, 10 pedestrian archetypes, animated hero character.</li>
            <li>Mission: Fetch-and-escape scenario introducing driving and combat basics.</li>
          </ul>
        </div>
      </section>

      <section id="roadmap">
        <h2>13. 12-Month Roadmap</h2>
        <div className="card roadmap">
          <div className="timeline-item">
            <strong>Milestone 1 (Months 1-3):</strong> Engine foundation — rendering core, ECS, physics integration,
            tooling prototypes.
          </div>
          <div className="timeline-item">
            <strong>Milestone 2 (Months 4-6):</strong> World streaming, AI navigation, audio system, scripting runtime.
          </div>
          <div className="timeline-item">
            <strong>Milestone 3 (Months 7-9):</strong> Content tooling, vertical slice city block, mission scripting.
          </div>
          <div className="timeline-item">
            <strong>Milestone 4 (Months 10-12):</strong> Polishing, optimization, networking prototype, vertical slice beta.
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Sprint</th>
                <th>Focus</th>
                <th>Key Deliverables</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td>
                <td>Engine bootstrap</td>
                <td>Project scaffolding, build pipeline, windowing, input, Vulkan renderer skeleton.</td>
              </tr>
              <tr>
                <td>2</td>
                <td>ECS foundations</td>
                <td>Entity registry, transform system, debug tools.</td>
              </tr>
              <tr>
                <td>3</td>
                <td>Rendering MVP</td>
                <td>Deferred G-buffer, lighting pass, shadow cascades.</td>
              </tr>
              <tr>
                <td>4</td>
                <td>Physics integration</td>
                <td>Bullet wrappers, vehicle prototype, collision layers.</td>
              </tr>
              <tr>
                <td>5</td>
                <td>AI navmesh</td>
                <td>Navmesh generation, pathfinding services, pedestrian behavior.</td>
              </tr>
              <tr>
                <td>6</td>
                <td>World streaming</td>
                <td>Tile loader, LOD impostors, async IO system.</td>
              </tr>
              <tr>
                <td>7</td>
                <td>Audio &amp; scripting</td>
                <td>OpenAL backend, Lua API, mission runtime.</td>
              </tr>
              <tr>
                <td>8</td>
                <td>Tools pipeline</td>
                <td>Map editor alpha, asset packer, shader compiler.</td>
              </tr>
              <tr>
                <td>9</td>
                <td>Content production</td>
                <td>City block art pass, vehicle set, pedestrian set.</td>
              </tr>
              <tr>
                <td>10</td>
                <td>Gameplay iteration</td>
                <td>Mission scripting, AI tuning, combat prototype.</td>
              </tr>
              <tr>
                <td>11</td>
                <td>Optimization</td>
                <td>Multithreading, SIMD passes, GPU profiling.</td>
              </tr>
              <tr>
                <td>12</td>
                <td>Vertical slice polish</td>
                <td>Bug triage, UX polish, performance validation.</td>
              </tr>
              <tr>
                <td>13</td>
                <td>Networking proto</td>
                <td>Client prediction, replication framework.</td>
              </tr>
              <tr>
                <td>14</td>
                <td>Stability</td>
                <td>Test automation, crash reporting, deployment pipeline.</td>
              </tr>
              <tr>
                <td>15</td>
                <td>Vertical slice beta</td>
                <td>Playtest-ready build, telemetry instrumentation.</td>
              </tr>
              <tr>
                <td>16</td>
                <td>Release prep</td>
                <td>Documentation, localization hooks, marketing beats.</td>
              </tr>
              <tr>
                <td>17-18</td>
                <td>Buffer &amp; stretch</td>
                <td>Risk mitigation, feature spillover, stabilization.</td>
              </tr>
              <tr>
                <td>19-20</td>
                <td>Final QA</td>
                <td>Regression suite, performance certification.</td>
              </tr>
              <tr>
                <td>21-24</td>
                <td>Launch readiness</td>
                <td>Vertical slice gold master, stakeholder review.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="code-snippets">
        <h2>14. Code Snippets</h2>
        <div className="card">
          <h3>Render Loop</h3>
          <pre>
            <code>{renderLoopSnippet}</code>
          </pre>
          <h3>ECS Update</h3>
          <pre>
            <code>{ecsSnippet}</code>
          </pre>
          <h3>AI Pathfinding &amp; Steering</h3>
          <pre>
            <code>{aiSnippet}</code>
          </pre>
          <h3>World Streaming Loader</h3>
          <pre>
            <code>{streamingSnippet}</code>
          </pre>
        </div>
      </section>
    </main>
  );
}
