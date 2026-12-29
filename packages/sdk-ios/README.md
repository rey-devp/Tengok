# Tengok iOS SDK (skeleton A4)

Source Swift mandiri untuk mengirim event perilaku ke collector Tengok dengan kontrak yang sama seperti web tracker.

## Penggunaan

Tambahkan `Sources/Tengok/Tengok.swift` ke target aplikasi iOS (atau buat Swift Package lokal yang menunjuk folder `Sources`), lalu:

```swift
Tengok.shared.init(config: .init(
    apiKey: "tk_...",
    endpoint: "https://api.example.com/api/v1/collect",
    appVersion: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String
))
Tengok.shared.start()

// Pada screen lifecycle:
Tengok.shared.trackScreen("home")
Tengok.shared.trackClick(
    screenName: "home",
    x: 120,
    y: 340,
    selector: "#primary-cta",
    elementKey: "primary-cta",
    menuKey: "home-primary"
)
Tengok.shared.trackScroll(screenName: "home", scrollDepth: 44)
```

Session dan visitor UUID tersimpan di `UserDefaults`. Flush berjalan dengan timer internal. SDK tidak menginstrumen UIKit secara otomatis pada skeleton ini.

## Batasan skeleton

- Belum ada distribusi Swift Package publik.
- Belum ada contoh aplikasi iOS lengkap di repo ini.
- Belum ada instrumentasi otomatis gestur/`UITableView`/`SwiftUI` lifecycle.
