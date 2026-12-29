import Foundation
#if canImport(UIKit)
import UIKit
#endif

/// Tengok iOS SDK (skeleton, A4).
///
/// Sends the same JSON contract as the web tracker to
/// POST /api/v1/collect?key=<apiKey>. This module intentionally depends
/// only on Foundation/UIKit so it can be added to an app target directly.
public final class Tengok: @unchecked Sendable {
    public struct Config: Sendable {
        public var apiKey: String
        public var endpoint: String
        public var platform: String
        public var appVersion: String?
        public var batchInterval: TimeInterval
        public var maxBatch: Int

        public init(
            apiKey: String,
            endpoint: String = "http://localhost:3001/api/v1/collect",
            platform: String = "ios",
            appVersion: String? = nil,
            batchInterval: TimeInterval = 5,
            maxBatch: Int = 200
        ) {
            self.apiKey = apiKey
            self.endpoint = endpoint
            self.platform = platform
            self.appVersion = appVersion
            self.batchInterval = batchInterval
            self.maxBatch = maxBatch
        }
    }

    public static let shared = Tengok()

    private var config: Config?
    private let lock = NSLock()
    private var queue: [[String: Any]] = []
    private var timer: Timer?
    private var started = false

    private var sessionId: String {
        if let existing = UserDefaults.standard.string(forKey: "tengok_sid") {
            return existing
        }
        let value = UUID().uuidString.lowercased()
        UserDefaults.standard.set(value, forKey: "tengok_sid")
        return value
    }

    private var visitorId: String {
        if let existing = UserDefaults.standard.string(forKey: "tengok_vid") {
            return existing
        }
        let value = UUID().uuidString.lowercased()
        UserDefaults.standard.set(value, forKey: "tengok_vid")
        return value
    }

    public func init(config: Config) {
        lock.lock()
        defer { lock.unlock() }
        guard self.config == nil else { return }
        self.config = config
    }

    public func start() {
        lock.lock()
        defer { lock.unlock() }
        guard let config, !started else { return }
        started = true
        timer = Timer.scheduledTimer(withTimeInterval: max(config.batchInterval, 1), repeats: true) { [weak self] _ in
            self?.flush()
        }
    }

    public func stop() {
        lock.lock()
        timer?.invalidate()
        timer = nil
        started = false
        lock.unlock()
        flush()
    }

    /// Record a view/screen entry. Call on screen appear/navigation.
    public func trackScreen(_ screenName: String) {
        var event = baseEvent(type: "click", screenName: screenName)
        event["selector"] = "screen_view"
        enqueue(event)
    }

    public func trackClick(
        screenName: String,
        x: Int,
        y: Int,
        selector: String? = nil,
        elementKey: String? = nil,
        menuKey: String? = nil
    ) {
        var event = baseEvent(type: "click", screenName: screenName)
        event["x"] = min(max(x, 0), 10_000)
        event["y"] = min(max(y, 0), 10_000)
        event["pageX"] = min(max(x, 0), 100_000)
        event["pageY"] = min(max(y, 0), 100_000)
        if let selector { event["selector"] = String(selector.prefix(500)) }
        if let elementKey { event["elementKey"] = String(elementKey.prefix(120)) }
        if let menuKey { event["menuKey"] = String(menuKey.prefix(80)) }
        enqueue(event)
    }

    public func trackScroll(screenName: String, scrollDepth: Int) {
        var event = baseEvent(type: "scroll", screenName: screenName)
        event["scrollDepth"] = min(max(scrollDepth, 0), 100)
        enqueue(event)
    }

    private func baseEvent(type: String, screenName: String) -> [String: Any] {
        lock.lock()
        let cfg = config
        lock.unlock()
        guard let cfg else { return [:] }

        let bounds = screenBounds()
        let width = max(1, min(Int(bounds.width.rounded()), 10_000))
        let height = max(1, min(Int(bounds.height.rounded()), 10_000))
        let device: String = width < 640 ? "mobile" : (width < 1024 ? "tablet" : "desktop")

        var event: [String: Any] = [
            "type": type,
            "path": screenName,
            "sessionId": sessionId,
            "visitorId": visitorId,
            "device": device,
            "platform": cfg.platform,
            "screenName": screenName,
            "screenW": width,
            "screenH": height,
            "locale": String(Locale.current.identifier.prefix(35)),
            "viewportW": width,
            "viewportH": height,
            "documentW": width,
            "documentH": height,
            "ts": Int(Date().timeIntervalSince1970 * 1000),
        ]
        if let appVersion = cfg.appVersion {
            event["appVersion"] = String(appVersion.prefix(64))
        }
        return event
    }

    private func screenBounds() -> CGRect {
        #if canImport(UIKit)
        return UIScreen.main.bounds
        #else
        return CGRect(x: 0, y: 0, width: 390, height: 844)
        #endif
    }

    private func enqueue(_ event: [String: Any]) {
        lock.lock()
        guard config != nil, !event.isEmpty else {
            lock.unlock()
            return
        }
        queue.append(event)
        let shouldFlush = queue.count >= (config?.maxBatch ?? 200)
        lock.unlock()
        if shouldFlush { flush() }
    }

    public func flush() {
        lock.lock()
        guard let cfg = config, !queue.isEmpty else {
            lock.unlock()
            return
        }
        let batch = queue
        queue.removeAll()
        lock.unlock()

        guard let endpoint = URL(string: "\(cfg.endpoint)?key=\(cfg.apiKey)") else { return }
        var request = URLRequest(url: endpoint, timeoutInterval: 10)
        request.httpMethod = "POST"
        request.setValue("text/plain; charset=utf-8", forHTTPHeaderField: "Content-Type")
        request.setValue("TengokIOS", forHTTPHeaderField: "User-Agent")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["events": batch])

        URLSession.shared.dataTask(with: request) { _, _, _ in
            // Best-effort delivery, matching the web SDK behavior.
        }.resume()
    }
}
