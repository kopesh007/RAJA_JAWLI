# Raja Jawli Showroom Studio

The editor has five independent showroom sections. Changing an item in one section leaves the others alone, even when they use the same photo. Store settings are shared.

## Open the studio

1. Double-click **Start Admin.cmd** on this computer. For a new checkout, install the Node dependencies with `npm ci` first.
2. You can also open [Showroom Studio](http://localhost:4185/admin) while the showroom is running. The first visit lets the store owner set a password of 10–128 characters. Keep it somewhere safe. There is no default password.
3. Choose a thumbnail, edit the item and click **Save changes**. Refresh an open showroom tab to see the new version. Sign out when finished.

## Prepare the storefront

- **Store** controls the showroom phone number for every Call button. Include the country code. Leaving the field blank disables dialing.
- **Silks for Every Celebration** manages the collection portraits in the temple frames. Choose a title and a photo.
- **Find your signature drape** manages the featured looks. Set a photo, title, swatch label and colour. Add optional description, drape and styling notes.
- **Try the Look** has separate rails for Sarees, Shirts, Pants and Kidswear. Pick the category before choosing **New**. Follow the phone photo steps below. Save and use **View shop** to preview the selected rail.
- **Woven for the occasion** manages the priced cards. Set a portrait, title, fabric and whole-rupee price. After entering a real price, uncheck **Show as sample price**.
- **Silk in motion** accepts short MP4 or WebM files that your browser can play, up to 80 MB and two minutes each. A vertical 9:16 MP4 works best. The editor makes a cover from the clip. Set the video type to a short label such as **Try-on** or **Advertisement**. Select the related card, or leave it as a film without a product. Only upload footage you have permission to show.
- Use the arrows by **Show in shop** to change display order, then save. Clear **Show in shop** to hide an item. Hiding a product also hides its button on linked videos. Removing a product unlinks it from those videos.

## Hang a shirt, pants or kidswear from a phone photo

1. Lay the garment flat on a plain surface in a contrasting colour. Keep the front visible, sleeves straight and both trouser legs in view. Photograph from directly above. Leave space around all sides.
2. In **Try the Look**, select **Shirts**, **Pants** or **Kidswear**, then **New**. Enter a name and choose your photo.
3. **Fit to hanger** removes the background on this computer and straightens the garment in the rail preview. Use **Erase** and **Restore** on the left to touch up edges. **Undo** reverses the last brush stroke. **Reset** discards current edits and recalculates the automatic fit.
4. Check the neckline or waistband in the preview. **Wooden hanger** fits the collar and **Trouser clips** grip the waistband. Select **Hanger in photo** if the original hanger is visible. Use **Straighten** to fine-tune the angle of the whole garment. Centre, height and width adjust the hanger. Sleeve length and outfit style control the camera fit.
5. Choose **Use on rail**, then **Save changes**. Use **Adjust hanger** to edit the placement later. The editor stores the transparent cutout and hanger settings. Keep the original photo for future changes to areas removed from the saved cutout.

For a photo with a wooden hanger and a missing metal hook, select **Hook only**. The editor tries to detect an exposed wooden arch automatically. Check the result before saving.

Use **Zoom** to cycle through 1×, 2× and 3×. At higher zoom, select **Pan photo** to drag the view. Select **Erase** or **Restore** to resume brushing. The circle shows the brush diameter in screen pixels. Zoom in for finer detail or change the size with the slider or the **[** and **]** keys.

**Ctrl+Z** undoes a stroke, rotation, reset or hanger adjustment. **Ctrl+Shift+Z** or **Ctrl+Y** redoes it. On a Mac use Command instead of Ctrl. History lasts while the editor is open. For an older cutout that lost part of the garment, select the original photo again to run the updated background removal.

Choose **Keep original photo** to bypass the cutout and check the hanger setting before saving. Older flat uploads get an automatic preview. Use **Fit photo to hanger** to review it. If an older image was already stretched into a template, upload the original photo again to recover its proportions.

The local Node preview runs U²-Net with ONNX Runtime. Preparation requires no external photo service or credits. A plain background and even lighting help with pale fabric, shadows and fine edges.

## Put a saree on the hanger from a phone photo

1. Lay a long, flat panel of the saree on a plain surface that contrasts with the fabric. Show the border along the right side and the hem at the bottom. Photograph it from directly above in even light. Leave some background around all four edges.
2. Open **Try the Look → Sarees → New**, enter the name and choose the photo. An ordinary JPG opens **Drape your saree**. For an existing flat upload, choose **Fit photo to hanger**.
3. Check the suggested corners. Drag each dot just inside the fabric or focus it and use the arrow keys. Use **Rotate** for sideways photos. The preview uses everything inside the outline, including any hands, packaging or shadows. If the fabric is bunched up or partly hidden, take a flatter photo.
4. Choose **Use hanging saree**. You can **Adjust fabric crop** until you click **Save changes**. Open **View shop** to check the rail.

The browser fits the visible fabric onto the Crimson wedding silk template. The folds and lighting are simulated, so check the colour, pattern and border before publishing. This uses no external AI service. The hanging version is the only image uploaded in this mode. Keep the original on your device for future edits.

Choose **Keep original photo** for a prepared image. Transparent cutouts skip the automatic editor. Check **Photo already includes a hanger** if a hanger is visible in the original.

## Photos and camera fitting

Photos can be JPG, PNG or WebP up to 10 MB. Uploaded and replaced garments in all four rails support **Try On** after saving. Refresh any open storefront tab. The fitting preview uses the visible fabric and a garment template. Patterns, proportions and fit can differ from the real item. For sarees it simulates a coordinating blouse and cannot identify the exact blouse supplied.

For new photos in **Silks for Every Celebration**, **Find your signature drape** and **Woven for the occasion**, choose **Try-on category**. These sections default to sarees. Use a clear view of the garment alone, since people, packaging and backgrounds may become part of the texture. Linked films open the product with its Try On button. Standalone advertisements have no garment.

## Local storage

The Node preview listens on this computer only. Sessions expire after eight hours or a server restart. Keep a private backup of `.showroom` with the password hash, saved data, and uploaded files. It is excluded from Git. Removing a card or reel unlists it but retains its uploaded file on disk.

Opening the static files without the preview shows the bundled demo. Public deployment needs a hosted service with persistent media storage, HTTPS and an owner account provisioned before opening access. Do not expose the development server or the private folder.
