# Tapify / Tappy — Cleaned English Transcript

**Source:** `Screen Recording 2026-10-28 203758.mp4` (9:38, 1918×1198, 30 fps)
**Speech:** Hindi/Hinglish, 1:15.7–9:37.2. The opening 1:15 is silent.
**Method:** faster-whisper `large-v3` on normalised audio, `translate` task, VAD, `condition_on_previous_text=False`. Two overlapping passes were used (0–220 s and 214–470 s, plus 468–578 s). The first pass with previous-text conditioning looped after 3:37; the later passes recovered real speech.
**Translations are cleaned for readability, not verbatim.**

**Confidence:**
- `1:15–3:37` — high (clear speech; mean word probability ~0.85–0.94).
- `3:37–6:35` — medium-high (clear, but fast and colloquial; one beam-5 loop was resolved with a beam-1 pass).
- `6:35–7:47` — medium (the presenter talks over a playing reel; beam-1 recovered the key lines).
- `7:47–9:38` — medium-high (clear, but references to the existing app are ambiguous).

Square brackets mark an inferred word. `[?]` marks an unresolved word. “Loop discarded” marks a section where Whisper repeated one phrase for many seconds; it is not treated as speech.

---

## 0:00–1:15 — no speech

Screen only: WhatsApp chats, Instagram loading, Tappy reels. Audio is silent.

---

## 1:15–3:37 — the reference product and the core idea

**[1:15.7–1:17.2]** I couldn't hear my voice earlier; now I'm speaking.

**[1:17.2–1:23.8]** So the thing is: as soon as he scans the QR code, his own website opens.

**[1:23.8–1:28.4]** Then he said we have to put all the links that we need.

**[1:28.4–1:32.9]** And after going live, we have to copy this link from there.

**[1:32.9–1:39.5]** I don't know if it will show at the end, but yes, we have to copy that link and put it in the NFC.

**[1:40.9–1:43.5]** So if you open it via NFC, it will look like this.

**[1:43.5–1:46.7]** See, all this is needed in one thing, and we have to make our own website.

**[1:48.7–2:00.6]** And the thing is, not only this; this is the thing.

**[2:00.6–2:04.1]** He made his own card like this; this is the QR code.

**[2:04.1–2:07.4]** Not at the back; we have to keep our own website in our own admin dashboard.

**[2:08.9–2:11.9]** You can generate 10 QR codes yourself.

**[2:12.6–2:17.5]** You can generate 20 QR codes in one click, or 50 to 100.

**[2:17.5–2:17.9]** Understand?

**[2:18.1–2:20.4]** You can generate 100 QR codes yourself on this website.

**[2:21.6–2:24.5]** On this website, whenever you want, you can make it like this.

**[2:24.5–2:25.8]** You have to do something like that.

**[2:25.8–2:28.7]** And with each QR code there should be a special number.

**[2:28.7–2:30.0]** Like this one has a number below.

**[2:30.0–2:32.0]** So we will keep it with us.

**[2:32.0–2:36.2]** By chance, if someone has an issue and has to remove it from here…

**[2:36.2–2:39.9]** if he gives us this number, we can remove it.

**[2:39.9–2:42.3]** And we will have access to it.

**[2:42.3–2:44.0]** How to keep the QR code active…

**[2:44.0–2:46.3]** meaning it will remain active the whole time.

**[2:46.9–2:50.4]** If someone has to deactivate it, we remove the link from there.

**[2:50.4–2:51.4]** We can remove it and deactivate it.

**[2:51.4–2:52.6]** We have to do something like this.

**[2:52.6–2:56.0]** And we have to do the same with Instagram.

**[2:57.3–2:58.3]** Where is it?

**[2:59.5–3:00.4]** With this card.

**[3:00.4–3:04.8]** I will do this with Google.

**[3:04.8–3:06.3]** There will be no issue with Instagram.

**[3:06.3–3:09.9]** The main thing is that we have to make a link for the last one.

**[3:11.0–3:12.7]** First, the QR code will be scanned.

**[3:12.7–3:15.7]** After scanning, we fill all the details in it.

**[3:15.7–3:17.9]** Instagram, Google and WhatsApp.

**[3:17.9–3:22.9]** And after filling it on our website, its own profile is created.

**[3:22.9–3:24.2]** Its own URL is created.

**[3:24.2–3:26.2]** And we copy that URL into the NFC.

**[3:26.8–3:28.9]** So if you tap the NFC, it should open its own profile.

**[3:29.7–3:31.0]** Understand?

**[3:31.2–3:33.3]** We need our own website.

**[3:33.9–3:34.1]** And…

**[3:34.0–3:36.0]** And what was I going to show you?

---

## 3:37–6:35 — reading and explaining the ChatGPT specification

**[3:37.9–3:39.7]** I was looking at the chat and I saw that I need these things.

**[3:45.2–3:46.0]** One second.

**[3:57.3–3:58.4]** Technology stack, etc.

**[3:59.1–4:05.5]** There should be an admin dashboard with a Design Studio, QR inventory and a bulk QR code generator.

**[4:05.8–4:06.6]** And what we have to do is…

**[4:07.6–4:08.9]** Wait, let me show you the top.

**[4:11.6–4:13.8]** I have named it Tapify, but that is not the final name.

**[4:15.6–4:26.6]** The QR codes will be generated in bulk, and there will be 3 types of designs: the default Google design, the default Instagram design, and the black one — the third one is a different design.

**[4:27.6–4:36.6]** Whenever we want, we can make 10 QR codes; if we make 10, we have to select [the design] ourselves.

**[4:36.6–4:44.1]** Let's say we have made 10 QR codes and want to put them on Google Review.

**[4:44.1–4:47.2]** So we select that design and it becomes a document.

**[4:47.2–4:54.3]** And 10 cards will be printed on it, and 10 QR codes will be placed on it automatically. It should be like this.

**[4:55.7–4:59.1]** And then we can copy that document and send it to the manufacturer.

**[4:59.1–5:01.6]** So it will be printed directly on the acrylic sheet.

**[5:04.1–5:08.3]** Not only 10, but also 20, 30, 40, 50 cards.

**[5:12.6–5:15.0]** Download files, send to manufacturer.

**[5:22.8–5:25.5]** Keep your own dashboard.

**[5:27.3–5:30.4]** Active cards should be shown to you.

**[5:30.5–5:33.1]** Every QR code should have data.

**[5:31.3–5:34.2]** You should have a QR code editor.

**[5:34.9–5:39.8]** And you should also keep a profile of the seller.

**[5:40.1–5:45.3]** You should have access to the app you download or log in to the website.

**[5:45.8–5:48.6]** So, keep a profile of the seller.

**[5:48.6–5:58.2]** And whoever sells the most per month should get 5–10 cards from us as a free extra gift.

**[6:03.7–6:06.5]** Every QR code should have a different name.

**[6:07.7–6:09.2]** Should have a different URL.

**[6:09.2–6:15.9]** The placement of the QR code should be directly pasted in the design when the document is generated.

**[6:15.9–6:19.2]** And we can download it directly.

**[6:21.0–6:22.5]** Batch ID, Card ID.

**[6:28.6–6:34.7]** We have to activate the card and see how it works.

---

### Note on 5:39–6:08

A beam-1 pass with no VAD resolved this section cleanly after the beam-5 pass looped on “You should keep a profile of the person who sold it.” The seller profile, app/website access and 5–10 free cards for the top monthly seller are therefore **confirmed speech**, not a hallucination. The loop was a decoding artifact.

---

## 6:35–7:47 — reference cards on WhatsApp

The screen switches to WhatsApp and plays a vertical video of the physical cards. Speech is sparse and overlaps the reel.

**[6:39.1–6:41.0]** This is the rest of the design.

**[6:45.9–6:47.5]** This is the design of the card.

**[7:02.9–7:04.5]** This is the design of Instagram and Google.

**[7:10.9–7:11.9]** This is the scene.

**[7:12.9–7:15.5]** We need this kind of QR code under every card.

**[7:22.9–7:24.5]** I will show you the link of the chat.

**[7:40.9–7:41.8]** First it was this, yes.

**[7:43.9–7:46.5]** Whatever type of phone… customer buys card…

---

## 7:39–8:11 — the dynamic-QR explanation, and ChatGPT's warning

**[7:42.1–7:42.9]** This was the first one.

**[7:45.8–7:46.7]** Tap/type whatever it is.

**[7:47.5–7:53.4]** Customer buys card → clear → activate → enter business links → click activate → profile page created → scan and tap NFC card.

**[7:54.3–7:55.3]** That's all you have to do.

**[8:01.0–8:01.7]** And yes…

**[8:01.7–8:10.6]** Now I have to do one thing: I have to show in my dashboard whether it is active or inactive.

---

## 8:11–9:38 — the user's request, the review resolver and the app features

**[8:11.6–8:16.1]** The thing is, as soon as we open any business, we don't get a review link directly.

**[8:16.1–8:24.1]** For that, there is a website called “Productmate” [`?`] which compiles it. For example, if you enter the Google Maps link, it directly gives you the link of the review page.

**[8:24.1–8:28.1]** So we have to embed that thing in our own app.

**[8:28.1–8:33.3]** Their app is their own. They have not brought any such feature into it.

**[8:33.3–8:39.4]** But I have to bring it into my app.

**[8:39.4–8:46.5]** So this is the scene, and there are a lot of features in it.

**[8:46.5–8:50.1]** Let me show you.

**[8:50.1–8:53.7]** In the app, you have to paste the Google review link.

**[8:53.7–8:56.0]** And there is an option called “Write to NFC”.

**[8:56.0–8:58.0]** If you tap on it, it will ask you to approve.

**[8:58.0–9:00.2]** And it will ask you to tap/read the NFC.

**[9:00.2–9:02.0]** So it automatically gets pasted.

**[9:02.0–9:05.2]** And that's it.

**[9:05.2–9:08.0]** There is also a QR code search option in the app.

**[9:08.0–9:13.8]** In this app you can search your own QR code and then appeal to remove this link.

**[9:13.8–9:16.8]** Remove this link, whatever it is.

**[9:16.8–9:21.0]** And all the NFC cards you have done will have NFC history.

**[9:21.0–9:23.4]** And diagnostics will remain.

**[9:23.4–9:24.4]** Whatever it is.

**[9:24.4–9:28.2]** This is the scene.

**[9:28.2–9:33.3]** If you don't understand anything, let me know.

**[9:33.3–9:38.0]** I will explain it again.

---

## Notes on uncertain words

- **“Productmate”** — the presenter names a third-party site that turns a Google Maps link into a direct review link. The name is unclear. Functionally it is a place-ID / review-link resolver.
- **Reseller rewards** — the “top seller gets 5–10 free cards” line was recovered by a beam-1/no-VAD pass after a beam-5 pass looped on the preceding sentence. It is treated as confirmed speech, but the business rules (eligibility, monthly window) still need the user's decision.
- **“Clear”** in the 7:47 flow is probably “customer buys card, [it is] clear, activate…” rather than a product step. The diagram says “CUSTOMER BUYS CARD → CLICK ACTIVATE”.
- The speaker sometimes says “seller” where the written spec says “customer”; the report flags the role ambiguity.
