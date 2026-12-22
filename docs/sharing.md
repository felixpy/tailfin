# Share a flight

Open **Esc → Flyby → Share**, or select a photo in **Album** and choose **Share view**. On localhost you get a portable code. A shared site uses the same code in a link. If the share sheet is unavailable, Tailfin tries the clipboard.

Paste the message into **Flyby → Import**, check the view and choose **Fly here**. Try this approach over Lofoten.

```text
tf:version=1;lat=67.98178;lon=12.90236;alt=6000;hdg=180;aircraft=a350-1000;shot=7;weather=golden-cumulus;cloud=0.51;sunEl=14;sunAz=238;yaw=0;pitch=0;zoom=1;targetX=7770.6;targetZ=5479;fov=32
#Tailfin
```

For a destination alone, use **World atlas → Copy flyby link**. When a friend sends a desktop link starting with `http://127.0.0.1:37269/`, paste it directly into **Flyby → Import**. Import also accepts a landmark ID such as [`lofoten-islands`](http://localhost:5173/?flight=tf:version=1;landmark=lofoten-islands) or a coordinate pair such as `68.15, 13.61`.

In view 1, drag to orbit and right-drag to pan. Both the album and flight codes keep the framing. When present, `panX` and `panY` describe horizontal and vertical displacement in fractions of the vehicle span. Press 1 again to centre the chase camera.

A flight code shares a starting position, aircraft, camera and conditions. A vehicle can include a named paint preset (`livery=rime`) and, where enabled, a pilot or rider (`rider=robot`, `rider=pilot` or the saddle-only `rider=astronaut`) or an empty seat (`rider=-`). For the A350’s film colours, pair `livery=bourget` with `rider=robot`. The design reuses the red and gold palette of the An-225 as a tribute. Missing fields retain the current selections. Replaying a photo or flight code overrides these choices for the session and leaves saved hangar preferences intact. A preset ID carries no custom lettering or social handles. If the mount is still installed but the rider has been removed, the local album uses the mount's default rider for replay and keeps the original photo and rider ID. Reinstalling the rider restores the pairing. Flight codes require the named plugins and leave out photos, custom markings and activity progress. Weather and terrain can change. For repeatable camera motion, share a [camera plan](recording.md).

**Check the coordinates before posting.** Links can appear in browser history and request logs. Pasting a code into Import reads it locally. Photographs may reveal a painted name or handle.

## Post to the project

A [Flyby issue](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml) showcases a view. Include the code and what to watch for. Add a warning before any flashing imagery. Sharing a flight does not grant permission to republish it.

## Credit the sources you used

Adjust this starting point for the location, year, imagery providers and soundtrack in your work. Keep the attribution near the image or in the video credits and post description. See [all providers, licenses and sound credits](third-party.md).

> Captured in [Tailfin](https://github.com/felixpy/tailfin) by [Felix Yang](https://github.com/felixpy). Imagery © Esri and its licensors. Elevation via [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/). [OpenFreeMap](https://openfreemap.org/) · [© OpenMapTiles](https://openmaptiles.org/) · Data from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Night lights via NASA GIBS, VIIRS 2016.

If EOX imagery is visible, add [EOxCloudless](https://cloudless.eox.at/) by EOX IT Services GmbH, containing modified Copernicus Sentinel data 2021. Include the relevant sample authors, licenses, links and modifications for any recorded audio. Use the [sound ledger](../public/assets/audio/audio-credits.txt) and [sound credits](third-party.md#sound).
