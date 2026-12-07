# Town-wide technical stabilisation and usability sprint (user brief, 6 Dec 2026)

Recurring technical issues across individual venues are affecting the overall experience and our ability to evaluate visual quality. Carry out a centralised technical investigation and stabilisation pass across the Himalayan town.

Do not redesign approved buildings or change their artistic direction.

## A. Rendering stability
Investigate and resolve:
- z-fighting and overlapping geometry
- flickering furniture, floors, walls, windows and decorative surfaces
- shadow flickering and shimmering
- texture aliasing and mipmapping issues
- near and far camera clipping-plane configuration
- unstable LOD transitions
- frame-time spikes and inconsistent frame pacing

Capture direct application recordings, to tell rendering defects apart from artefacts introduced by filming the laptop screen. Identify root causes before implementing fixes.

## B. Camera system
Implement and validate one consistent shared camera system across the entire town. Resolve:
- camera shaking or shivering
- sudden rotation or position jumps
- snapping when entering buildings
- unexpected vertical movement and head-dropping
- clipping through walls and furniture
- collision oscillation
- obstructed views inside small rooms
- abrupt distance changes

Investigate whether the camera, avatar, physics and animation updates conflict. Implement smooth collision recovery, frame-rate-independent movement and suitable indoor camera distances. Evaluate an optional first-person mode without adding unnecessary complexity.

## C. Movement and navigation
Make the experience comfortable for visitors who have never played a 3D game. Audit:
- walking and turning speeds, acceleration and deceleration
- keyboard and mouse responsiveness, mobile touch controls
- doorway clearance, stairs and slopes, furniture collisions
- interaction distances
- avatar grounding and scale
- stuck-position recovery

Users must be able to enter, explore and exit every venue naturally. Do not simply disable collisions to fix navigation.

## D. Indoor and outdoor lighting consistency
Investigate why interiors look excessively blue from outside but change appearance when the avatar enters. Audit:
- ambient and hemisphere lighting
- environment maps and reflections
- exposure and tone mapping
- material base colours
- indoor/outdoor lighting transitions
- shadow configuration
- light leaking through walls
- window materials and transparency
- any camera-position-dependent lighting behaviour

Keep interiors warm and inviting, with subtle cool winter lighting outdoors. Do not compensate for blue light with excessive orange lights or by permanently tinting materials. A room should look the same through its entrance as from inside.

## E. Signage and wayfinding
Create a shared signage standard for the town. Audit all approved signs for missing, unreadable, wrongly positioned or obstructed ones. Every venue needs:
- a readable exterior name
- a clear description of its purpose
- visible internal room signs where needed
- clear entrance and exit identification
- consistent interaction prompts

For The House of Fortune, verify specifically:
- The House of Fortune — Kismat Ka Pitara
- Mithu — The Little Oracle
- Complimentary Tarot Card
- Private Tarot Reading
- Astrology Consultation
- Booking and Waiting Area

Keep the approved English-first bilingual signage approach. Provide directional signage at important town junctions, and make sure the shared map is easy to reach.

## F. Testing
Test the shared fixes across representative environments:
- the central square and market street
- The House of Fortune, Chitthi Ghar, the Mountain Table, the Kashmiri Courtyard, the International Café
- outdoor trails, bridges, stairs and slopes

Test both high and low graphics settings. Measure FPS and frame-time consistency (percentiles, spikes), not only average FPS. Record before-and-after walkthroughs.

## G. Development rules
- One source of truth for shared systems; no venue-specific camera or controller implementations.
- Preserve approved architecture and artistic decisions.
- Coordinate with active integration agents to avoid conflicting changes.
- No paid services or assets; keep the performance budgets.
- Record root causes, fixes and unresolved issues in TESTING_BOOK.md and PROGRESS.md.

First, provide a diagnostic report that separates issues coming from shared systems from those needing local venue fixes. Then implement the fixes in priority order. Do not mark the town as stabilised until the fixes have been validated through integrated walkthroughs.
