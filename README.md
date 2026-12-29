# Dance Shader

**Open `DanceShader.html` and click _Play demo_ in the Music panel to start the dance.** The dancer stands still until the music starts. The demo plays **Iron Vanguard** in **Contemporary** style.

DanceShader turns a song into a real-time 3D dance in your browser. It matches motion-capture clips to the music, times each step to the beat and uses changes in bass, percussion and loudness to shape the dancer’s gestures. The app runs offline and keeps your audio on your device.

The 10-second preview plays **Iron Vanguard** with sound. Use the player controls to play, pause, and move through the clip.

https://github.com/user-attachments/assets/73c51dfe-fa85-43a5-b0a7-a5f9d7833988

The same recording is in [`docs/dance.mp4`](docs/dance.mp4).

## Run it locally

1. Download the repository using **Code → Download ZIP** and extract it.
2. Open **DanceShader.html** in a desktop browser with WebGL 2 enabled. The standalone file includes the character, motion data, shaders and demo song.
3. Click **Play demo** or choose **+ Add MP3** to dance to your own music. Once a song is loaded, use **Replace** to switch tracks.

![DanceShader playing Iron Vanguard with Contemporary selected and audio response controls visible](docs/performance.png)

Press **Space** to pause or resume. When paused, the dancer lowers her arms and plants both feet. You can move the playhead while she rests. Resume to continue from that point with your selected style. [View the full studio at rest](docs/studio.png).

## Try a different dance

Choose **Single** to stay with one style, or **Follow music** to let the app reassess the song every 4, 8 or 16 beats. A steady passage can keep the same style across several phrases. When a style changes, the dancer blends into the next one over 1½ beats.

| Key | Style | What to watch for |
| --- | --- | --- |
| **1** | Disco | Diagonal reaches and a rolling hip groove |
| **2** | Ballad | Gentle weight shifts and slow, open gestures |
| **3** | Hip hop | Low bounces, shoulder rolls and forward pushes |
| **4** | Korean street | Shoulder isolations, face framing and sharp stops |
| **5** | Contemporary | Wide sweeps, side bends and extended reaches |

Press **R** to remix the upcoming movements while the song continues. Click **Play demo** to restart Iron Vanguard in Contemporary.

## Shape the response to the music

**Kick** controls the weight of landings, **Attack** brings out quick accents in the shoulders and hands, and **Energy** changes the reach of the arms and the depth of each weight shift. Separate **Stomp**, **Snap**, **Swing** and **Head shake** sliders control responses to sudden changes.

Under **Limb response**, try setting **Palms** to **Attack** and **Feet** to **Beat grid**. Watch how the wrists respond to sharp sounds while the feet keep time. **Reset bands** restores the defaults shown below.

![Limb response controls for upper arms, forearms, palms, thighs, shins and feet](docs/limbs.png)

## Hair, clothing and wind

Under **Character**, enable **Wind** and pause the song. Change the direction and watch the hair tips and skirt hem follow the breeze while the dancer stands still. The wind runs independently of playback.

![Character controls with Long waves, Teal maxi dress and Wind enabled](docs/wind.png)

The default outfit pairs **Long waves** with a **Teal maxi dress**. You can switch the hair and clothing independently. **Motion smoothing** starts at 85% to soften sudden reversals while keeping the support foot planted. **Hair & cloth** adjusts how much the hair and fabric trail the body during turns.

## Camera and export

Drag the dancer to orbit, scroll to zoom or press **F** for fullscreen. The portrait canvas defaults to **720 × 1280**. Choose **Ultra** for 1080 × 1920, or **Auto** to adapt live resolution to your device. The **Chroma green** backdrop is available for compositing.

| Goal | How to export |
| --- | --- |
| Save the current pose | Choose **Export → PNG**. |
| Record a dance with music | Seek to the starting point, choose **MP4** or **WebM** and enable **Include track audio**. |
| Record a silent dance | Keep the song loaded and clear **Include track audio**. |
| Record wind alone | Remove the song, turn on **Wind** and export a video. |

Video export renders frame by frame at 24, 30 or 60 fps for up to 60 seconds at a time. A paused song still drives a video export from the selected playhead position. Available codecs depend on the browser.

## How it works

The preview above is a recording. In the app, WebGL 2 renders a skinned 3D character on every frame. The same song can produce different performances as you change the style, motion controls or remix the sequence.

- **Audio analysis** — A local worker measures frequency content and changes in loudness every 10 ms. Looking ahead lets the dancer raise a knee before a strong landing.
- **Motion matching** — Every two beats, the app compares upcoming musical cues with motion windows from nine capture recordings. It scores how well each candidate fits the music and connects to the current pose.
- **Foot placement** — A two-bone inverse kinematics solver holds the supporting foot in place while the other leg moves to its next beat.
- **Hair and fabric** — The simulation moves 50 hair guides and a skirt grid with 96 panels around the body and 24 rows from waist to hem. The renderer smooths these surfaces and adds fine strands, directional highlights and a woven finish.

<details>
<summary>Rendering detail and limitations</summary>

With long hair, the dress and curved subdivision enabled, the renderer submits the following triangle counts before pixel masking and the shadow pass.

| Quality | Portrait resolution | Triangles |
| --- | ---: | ---: |
| Draft | 360 × 640 | 131,832 |
| Standard | 540 × 960 | 180,616 |
| High | 720 × 1280 | 180,616 |
| Ultra | 1080 × 1920 | 247,736 |

The five styles share the same capture library. Their differences come from changes to posture, timing and movement paths. The beat grid assumes a steady tempo. If the steps drift, adjust **Tempo** and **Beat offset**. Fast turns can cause occasional clipping between the hair, clothing and hands.

</details>

<details>
<summary>Source files and tests</summary>

Open `index.html` to work with the separate source files. After editing them, rebuild the standalone app with `python3 bundle.py`.

| Files | Purpose |
| --- | --- |
| `music.js`, `demo.js` | Local audio analysis, playback and the embedded demo |
| `captures.js`, `motion.js` | Motion data, pose selection, style blending and rest transitions |
| `anatomy.js`, `figure.js` | Character, skinning, inverse kinematics, subdivision and wind |
| `render.js` | GLSL shaders, lighting, shadows and camera |
| `studio.js`, `studio.css`, `index.html` | Interface, playback controls and export |

Run the checks with a recent version of Node.js. No package installation is required.

```sh
node test-response.cjs
node test-limbs.cjs
node test-styles.cjs
node test-realism.cjs
node test-wind.cjs
```

</details>

## Credits

The motion capture data was obtained from [mocap.cs.cmu.edu](https://mocap.cs.cmu.edu/). The database was created with funding from NSF EIA-0196217.

- CMU subjects 60 and 61, takes 01, 02 and 04, and subject 94, takes 01, 02 and 03. BVH conversion by Bruce Hahne, retrieved from the [CMU motion capture mirror](https://github.com/una-dinosauria/cmu-mocap/tree/09a07f54f3bbb58797325f009282d0b2048a2871).
- Character and materials derived from `model_v2.glb`.
- Demo track — **Iron Vanguard**. The app includes the full recording. The preview uses a short excerpt.
- MP4 and WebM muxers by Vanilagy. License notices are included alongside the source.

## License

DanceShader is released under the [MIT License](LICENSE).

`mp4-muxer.js` and `webm-muxer.js` keep the copyright notices in [mp4-muxer-LICENSE.txt](mp4-muxer-LICENSE.txt) and [webm-muxer-LICENSE.txt](webm-muxer-LICENSE.txt).
