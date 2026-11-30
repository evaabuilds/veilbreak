# 📓 Eva's Dev Diary: Veilbreak

Har milestone ke baad yahan likhte hain: kya seekha, naye shabd, galtiyan aur unke fix.
Ye meri personal textbook hai (viva aur interview ke liye).

---

## Milestone 1: Hello World extension 🎭
**Date:** 29-30 Nov 2026

### Kya banaya
Ek chhota browser extension jo Chrome ke toolbar pe icon dikhata hai, aur click karne par "Veilbreak" popup kholta hai.

### Naye shabd (Glossary)
| Shabd | Simple matlab |
|---|---|
| **Browser extension** | Browser ke liye chhoti "app" jo use naya kaam sikhati hai |
| **Chromium** | Woh engine jispe Chrome, Brave, Edge, Opera chalte hain. Ek extension sab mein chalta hai |
| **manifest.json** | Extension ka ID card. Browser sabse pehle yahi padhta hai |
| **JSON** | Data likhne ka format: `"naam": "value"`, commas aur `{ }` ke saath |
| **Manifest V3** | Chrome extensions ka naya (version 3) format |
| **popup.html** | Icon pe click karne par khulne wali chhoti web page |
| **Load unpacked** | Store ke bina, PC ke folder se seedha extension chalana (testing ke liye) |
| **Developer mode** | Browser ka switch jo "Load unpacked" jaise developer options kholta hai |

### Yaad rakhne wali baatein
- `popup.html` badlo → bas icon dobara dabao, naya dikhega.
- `manifest.json` badlo → `chrome://extensions` mein Veilbreak card pe 🔄 **reload** dabana padta hai.
- JSON mein har line ke end mein comma, **siwaay** dabbe ki aakhri line ke. Saare naam `" "` mein.
- Folder picker mein address bar pe click → path paste → Enter. Sabse aasaan tareeka.

### Galtiyan aur fix
- Folder picker mein `veilbreak` folder nahi mil raha tha → address bar mein path paste karke mila.

### 🏅 Badge
**🧩 Extension Maker** - pehla browser extension khud load kiya!

### 🧠 Quiz ke sahi jawab (revision ke liye)
1. Sabse pehle **manifest.json** padhi jaati hai, extension ka **ID card**. (popup.html baad mein, jab icon dabao.)
2. manifest badla → `chrome://extensions` → Veilbreak card pe **🔄 reload**.
3. Haan, Edge mein chalega, kyunki Edge bhi **Chromium** engine pe bana hai.

### 🧪 Experiment
Popup ka message "Hello World!" se "Hello cutiee" kiya, save kiya, icon dabaya → turant badal gaya (bina reload). ✅
