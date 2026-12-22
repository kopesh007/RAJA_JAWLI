# Live try-on

Double-click **Start Showroom.cmd** on Windows or run **npm start** with Node.js 22 or later. The showroom opens on **localhost**. The on-device outfit preview needs no account.

1. Open [Bottle-green shirt](http://localhost:4185/?product=rack-shirts-1#category-rack). Choose **Try On** and allow camera access. If blocked, use the site controls beside the address bar to allow Camera, then select **Try again**.
2. Face the camera in even light with a fitted base layer. Keep shoulders and waist visible for shirts. Step back for full-length garments. Use the camera switch when multiple cameras are available.
3. Use the arrows beside the title to try more garments in the selected rail category. Use **Show original** to compare, adjust width and length, or select **Reset**.
4. **MediaPipe** opens by default for every item. It uses WebGL to fit the garment on this device, with no cloud credits or session timer. Select **Xmax** or **TryItOn** to review cloud options. Select **MediaPipe** to return to local fitting.
5. Close the fitting room to stop the camera. Leaving the tab also stops capture.

## What the preview does

Pose tracking controls the neckline, sleeves, waist, legs and hem. A second model separates hair, face, skin, clothing and accessories so visible features can pass in front of the fabric. The renderer uses local light and shadow from the camera. If detail detection fails, the pose and silhouette still work.

The garment is a live rendering of product textures. Archive sarees use representative drapes. Loose clothing, fast movement, angled poses, busy backgrounds and crossed arms can create visible edges or misalignment. The controls change the preview only. They do not measure physical size.

## Xmax Flash cloud preview

Admin uploads from all four rails are eligible for device and cloud previews. The rail editor fits shirts, trousers and kidswear to a silhouette and keeps the wood or clips separate from the camera texture. The local renderer uses the matching body, arm or leg coordinates. The cloud reference uses the garment alone. A new photo or a category change refreshes the TryItOn reference. On other product cards, set **Try-on category** in Admin after choosing an image.

For **Try the Look → Sarees**, the reference includes a blouse, sleeves, pleats and pallu. Published uploads use a simulated blouse made from the saree photo. The device preview and cloud providers use the same outfit. Xmax receives the outfit image and a request to render both pieces once you start the session. The generated blouse and fabric details may vary.

1. Install dependencies with `npm ci`. Save your [Xmax developer key](https://xmax.ai/docs/authentication) as `XMAX_API_KEY` in the ignored `.env.local` file or in the server environment. Set `XMAX_ENABLED=false` to disable this option.
2. Start the showroom, open the [blue pinstripe shirt](http://localhost:4185/?product=rack-shirts-6#category-rack) and choose **Try On**. Select **Xmax** and review the notice. **Start live try-on** shares the product reference and camera video with Xmax. Audio stays off.
3. Use the arrows for other garments on this rail. **Show original** leaves billing active. Stop with **Stop Xmax**, close the camera or leave the tab. Switching cameras also ends the cloud session.

This uses Xmax directly. Each launch requests one temporary key with a 75-second expiry, one concurrent connection and a 15-credit limit. The 30-second countdown includes connection setup. Changing garments keeps the same deadline. There is no automatic paid fallback. See [Xmax billing](https://xmax.ai/docs/resources/faq). Colours, prints and draping may differ from the physical item.

This is a local evaluation. The cap applies to a single session. A public deployment needs authenticated customer quotas, abuse protection and a review of camera data handling and consent.

## TryItOn cloud preview

1. Get a [TryItOn developer API key](https://tryiton.now/app/developer). Live sessions require usable credits. See the [quickstart](https://docs.tryiton.now/docs/guides/live-tryon-quickstart) and [billing rules](https://docs.tryiton.now/docs/concepts/live-tryon-billing).
2. Run **Set up TryItOn.cmd** in the project folder. The masked prompt saves the key to the Git-ignored `.env.local` file. The Node server can also read `TRYITON_API_KEY` from its environment. Keep the file private and out of any static site deployment.
3. Run **Start Showroom.cmd** and open the [Blue pinstripe shirt](http://localhost:4185/?product=rack-shirts-6#category-rack). Choose **Try On** and allow camera access. Select **TryItOn** to review the camera and credit notice. Only **Start live try-on** starts a cloud session.
4. Switch garments with the arrows. **Show original** compares the camera feed while billing continues. **Stop TryItOn** returns to device fitting. Closing, changing cameras or leaving the tab ends the session. The showroom caps each session at 30 seconds, with no automatic restart.

The server accepts catalog IDs and prepares a JPEG from the selected product artwork. Each ID is cached in memory for up to one day. Sarees and full outfits use the provider's dresses category. The green and plum archive looks use representative drapes. Verify prints and borders against real garments before relying on the result. The AI preview cannot establish physical fit.

The permanent API key stays on the server. After confirmation, TryItOn receives the garment image and the browser streams camera video to the media provider. No microphone access is requested. This setup is for a local trial with a single shopper. Public deployment would require authentication, per-shopper limits and a privacy review.

To turn off TryItOn, add `TRYITON_ENABLED=false` to `.env.local` and reopen the fitting room. This hides the option and disables the TryItOn routes. Remove the line to restore it. Xmax and MediaPipe remain available.

## Installation and checks

The site requires a browser with camera access and WebGL 2. Keep the [local model files](assets/mediapipe/README.md) and workers alongside the site. The local preview server listens only on this computer. Serve only the public site assets over HTTPS on a public host.

Run **npm test** to verify model hashes, local worker network restrictions, catalog textures, provider configuration, garment preparation and session handling. Tests use simulated provider responses and spend no credits.
