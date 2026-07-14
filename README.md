# 🖐️ MN AI Vision — Real-Time Finger Counter & Object Detection Dashboard

<div align="center">

![MN AI Vision Banner](https://img.shields.io/badge/MN%20AI%20Vision-Real--Time%20Detection-6366f1?style=for-the-badge&logo=tensorflow&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Hands-00bfa5?style=for-the-badge&logo=google&logoColor=white)
![TensorFlow.js](https://img.shields.io/badge/TensorFlow.js-COCO--SSD-ff6f00?style=for-the-badge&logo=tensorflow&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-a855f7?style=for-the-badge)

**A premium, fully browser-based AI dashboard for real-time hand tracking, finger counting, and multi-object recognition — no installs, no server, 100% private.**

[▶ Live Demo](#how-to-run) · [Features](#-key-features) · [How It Works](#️-how-the-finger-counter-works)

</div>

---

## 📸 Project Overview

**MN AI Vision** is a client-side web application that uses cutting-edge browser ML to:
- 🖐️ **Count fingers** in real time using 21 3D hand landmarks (MediaPipe Hands)
- 📦 **Detect 80+ everyday objects** with confidence scoring (TensorFlow.js COCO-SSD)
- 🔊 **Speak results aloud** via a smart Text-To-Speech voice engine
- 🎨 Render a **glowing hand skeleton overlay** directly on the webcam stream

Everything runs 100% in your browser — no backend, no uploads, absolute privacy.

---

## 🚀 Key Features

| Feature | Description |
|---|---|
| **Real-time Finger Counting** | Counts extended fingers (0–10) using 21 3D hand joint landmarks |
| **Hand Skeleton Overlay** | Glowing bone-and-joint visualization rendered directly over the video |
| **Active Finger Checklist** | Live HUD panels showing UP/DOWN state for Thumb, Index, Middle, Ring & Pinky |
| **COCO-SSD Object Recognition** | Detects 80+ object classes with bounding boxes and confidence scores |
| **TTS Voice Engine** | Speaks detected objects and finger counts with debounce and decay logic |
| **Voice Controls** | Toggle speech modes, adjust rate (0.5×–2×), pitch, and select system voice |
| **Dual Mode UI** | Switch between **Finger Count Mode** and **Object Scan Mode** with one click |
| **Detection Log** | Scrollable, clearable live log of all detection events |
| **Space-Theme UI** | Glassmorphism panels, glowing states, and smooth micro-animations |

---

## 📂 Project Structure

```
counting-the-fingers/
├── index.html      # Main HTML structure, CDN imports, and UI layout
├── style.css       # Full dark glassmorphism design system + animations
├── app.js          # All AI logic — MediaPipe, COCO-SSD, TTS, and UI control
└── README.md       # This documentation
```

---

## 🛠️ How to Run

Since the app uses your webcam and loads ML models over CDN, it **must be served over HTTP** (not opened as a raw `file://`). Choose any method below:

### ✅ Method 1: Python HTTP Server (Recommended)
```bash
# Navigate to the project folder
cd "counting the fingers"

# Start a local server on port 8080
python -m http.server 8080
```
Open **http://localhost:8080** in Chrome or Edge.

### ✅ Method 2: Node.js (npx)
```bash
npx http-server -p 8080
```
Open **http://localhost:8080** in your browser.

### ✅ Method 3: VS Code Live Server
1. Install the **Live Server** extension in VS Code
2. Right-click `index.html` → **Open with Live Server**

> **Browser Recommendation:** Google Chrome or Microsoft Edge for best MediaPipe performance.

---

## 🖐️ How the Finger Counter Works

The app uses **MediaPipe Hands** to detect 21 key landmarks on each hand in real time.

```
Landmark Map (simplified):
  4 (Thumb Tip)   8 (Index Tip)   12 (Middle Tip)   16 (Ring Tip)   20 (Pinky Tip)
  3               6               10                14              18
  2               5               9                 13              17
        Wrist (0)
```

### Detection Logic:
- **Index, Middle, Ring, Pinky**: If the finger **tip Y** is above the **PIP joint Y**, the finger is counted as **UP**.
- **Thumb**: Uses horizontal comparison. Checks if the thumb tip (landmark `4`) is extended **outward** from the inner joint (landmark `3`), accounting for left vs. right handedness.
- **Stabilization**: A **200ms debounce filter** prevents flickering counts and ensures voice readouts are clean and non-stuttering.

---

## 📦 How Object Detection Works

- **Model**: TensorFlow.js **COCO-SSD** (Common Objects in COntext, Single Shot MultiBox Detector)
- **Classes**: Detects 80+ everyday objects (person, phone, laptop, cup, book, etc.)
- **Performance**: Runs at a **throttled ~3 FPS** to avoid CPU lag while keeping hand tracking at 30+ FPS
- **Mirrored Bounding Boxes**: Bounding box coordinates are dynamically flipped to match the mirrored webcam feed, while text labels remain left-to-right readable

---

## 🔊 How the Voice Engine Works

The TTS engine uses a **state machine** to prevent audio overlap and repetition:
1. Only announces an object if confidence is **≥ 40%** (configurable via slider)
2. Only speaks when the detected object **changes** from the previous announcement
3. Includes a **1.2-second decay timer** — brief camera blockages don't cause re-announcements
4. Can be toggled independently for **objects** and **finger counts**

---

## 🎨 Tech Stack

| Technology | Purpose |
|---|---|
| **HTML5 / CSS3 / Vanilla JS** | Core structure, styling, and logic |
| **MediaPipe Hands** | 21-landmark real-time hand skeleton tracking |
| **TensorFlow.js** | In-browser ML runtime |
| **COCO-SSD** | Pre-trained object detection model |
| **Web Speech API** | Browser-native Text-To-Speech |
| **Canvas API** | Skeleton and bounding box rendering |

---

## 💡 Tips for Best Results

> **For Finger Counting:**
> - Keep your palm **directly facing** the camera
> - Ensure your hand is in a **well-lit** area
> - Hold your hand **still for ~200ms** if the count flickers

> **For Object Detection:**
> - Adjust the **Min. Confidence** slider to filter out weak detections
> - Brightly lit environments improve COCO-SSD accuracy significantly

---

## 📄 License

This project is open source under the [MIT License](LICENSE).

---

<div align="center">

Built with ❤️ by **Mohamed Nizamudeen**

</div>
