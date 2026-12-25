// Native launch screen: the PlasmoLens mark (100 x 120 dp/pt) centred on brand navy, so the first
// JS frame (src/components/Intro.tsx) can start from exactly the same picture and animate it.
// No extra package: plain config plugins from `expo/config-plugins`.
// - Android 12+ starting window: windowSplashScreenBackground + windowSplashScreenAnimatedIcon; an
//   icon without background is 288 x 288 dp and must fit a 192 dp circle.
//   https://developer.android.com/develop/ui/views/launch/splash-screen
// - Older Android: windowBackground layer-list (colour + centred bitmap).
// - iOS: SplashScreen.storyboard (UILaunchStoryboardName) with a named image in Images.xcassets.
// Assets are rendered from assets/splash/*.svg with rsvg-convert (see assets/splash/README).
const fs = require("node:fs");
const path = require("node:path");
const { AndroidConfig, withAndroidStyles, withAppDelegate, withDangerousMod } = require("expo/config-plugins");

const NAVY = "#13344A";
const art = (root, f) => path.join(root, "assets", "splash", f);

function withAndroid(config) {
  return withDangerousMod(config, ["android", (cfg) => {
    const root = cfg.modRequest.projectRoot;
    const res = path.join(cfg.modRequest.platformProjectRoot, "app/src/main/res");
    for (const d of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
      fs.mkdirSync(path.join(res, `drawable-${d}`), { recursive: true });
      fs.copyFileSync(art(root, `android-${d}.png`), path.join(res, `drawable-${d}`, "splashscreen_logo.png"));
    }
    fs.writeFileSync(path.join(res, "drawable", "splashscreen_window.xml"),
      `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background"/>
  <item><bitmap android:gravity="center" android:src="@drawable/splashscreen_logo"/></item>
</layer-list>
`);
    const colors = path.join(res, "values", "colors.xml");
    let c = fs.readFileSync(colors, "utf8");
    c = /name="splashscreen_background"/.test(c)
      ? c.replace(/(<color name="splashscreen_background">)[^<]*(<\/color>)/, `$1${NAVY}$2`)
      : c.replace("</resources>", `  <color name="splashscreen_background">${NAVY}</color>\n</resources>`);
    fs.writeFileSync(colors, c);
    fs.mkdirSync(path.join(res, "values-v31"), { recursive: true });
    fs.writeFileSync(path.join(res, "values-v31", "styles.xml"),
      `<resources>
  <style name="Theme.App.SplashScreen" parent="AppTheme">
    <item name="android:windowBackground">@drawable/splashscreen_window</item>
    <item name="android:windowSplashScreenBackground">@color/splashscreen_background</item>
    <item name="android:windowSplashScreenAnimatedIcon">@drawable/splashscreen_logo</item>
  </style>
</resources>
`);
    return cfg;
  }]);
}

// MainActivity switches to AppTheme in onCreate, before JS has drawn anything. Giving AppTheme the
// same window background keeps the logo on screen until the intro's first frame.
function withWindow(config) {
  return withAndroidStyles(config, (cfg) => {
    for (const parent of [AndroidConfig.Styles.getAppThemeGroup(), { name: "Theme.App.SplashScreen", parent: "AppTheme" }])
      cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
        add: true, parent, name: "android:windowBackground", value: "@drawable/splashscreen_window",
      });
    return cfg;
  });
}

/** sRGB hex -> Display P3 components (same D65 white point and transfer curve). */
function toDisplayP3(hex) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const enc = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  const v = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const m = [[0.8225, 0.1774, 0], [0.0332, 0.9669, 0], [0.0171, 0.0724, 0.9108]];
  return m.map((row) => enc(row.reduce((sum, k, j) => sum + k * v[j], 0)).toFixed(4));
}

function withIos(config) {
  return withDangerousMod(config, ["ios", (cfg) => {
    const root = cfg.modRequest.projectRoot;
    const app = path.join(cfg.modRequest.platformProjectRoot, cfg.modRequest.projectName);
    const set = path.join(app, "Images.xcassets", "SplashScreenLogo.imageset");
    fs.mkdirSync(set, { recursive: true });
    for (const s of [1, 2, 3]) fs.copyFileSync(art(root, `ios@${s}x.png`), path.join(set, `logo@${s}x.png`));
    fs.writeFileSync(path.join(set, "Contents.json"), JSON.stringify({
      images: [1, 2, 3].map((s) => ({ idiom: "universal", filename: `logo@${s}x.png`, scale: `${s}x` })),
      info: { version: 1, author: "expo" },
    }, null, 2));
    const [r, g, b] = [1, 3, 5].map((i) => (parseInt(NAVY.slice(i, i + 2), 16) / 255).toFixed(4));
    // Stored as the Display P3 equivalent of the sRGB navy React Native draws (same colour). On the
    // Simulator this made the live launch screen match the intro exactly; the Simulator's cached
    // launch snapshot still renders a slightly bluer navy (check on a real iPhone).
    const p3 = toDisplayP3(NAVY);
    const colors = path.join(app, "Images.xcassets", "SplashScreenBackground.colorset");
    fs.mkdirSync(colors, { recursive: true });
    fs.writeFileSync(path.join(colors, "Contents.json"), JSON.stringify({
      colors: [{ idiom: "universal", color: { "color-space": "display-p3", components: { red: p3[0], green: p3[1], blue: p3[2], alpha: "1.000" } } }],
      info: { version: 1, author: "expo" },
    }, null, 2));
    fs.writeFileSync(path.join(app, "SplashScreen.storyboard"), `<?xml version="1.0" encoding="UTF-8"?>
<document type="com.apple.InterfaceBuilder3.CocoaTouch.Storyboard.XIB" version="3.0" toolsVersion="24093.7" targetRuntime="iOS.CocoaTouch" propertyAccessControl="none" useAutolayout="YES" launchScreen="YES" useTraitCollections="YES" useSafeAreas="YES" colorMatched="YES" initialViewController="EXPO-VIEWCONTROLLER-1">
    <device id="retina6_12" orientation="portrait" appearance="light"/>
    <dependencies>
        <deployment identifier="iOS"/>
        <plugIn identifier="com.apple.InterfaceBuilder.IBCocoaTouchPlugin" version="24053.1"/>
        <capability name="Named colors" minToolsVersion="9.0"/>
        <capability name="Safe area layout guides" minToolsVersion="9.0"/>
        <capability name="documents saved in the Xcode 8 format" minToolsVersion="8.0"/>
    </dependencies>
    <scenes>
        <scene sceneID="EXPO-SCENE-1">
            <objects>
                <viewController storyboardIdentifier="SplashScreenViewController" id="EXPO-VIEWCONTROLLER-1" sceneMemberID="viewController">
                    <view key="view" userInteractionEnabled="NO" contentMode="scaleToFill" insetsLayoutMarginsFromSafeArea="NO" id="EXPO-ContainerView" userLabel="ContainerView">
                        <rect key="frame" x="0.0" y="0.0" width="393" height="852"/>
                        <autoresizingMask key="autoresizingMask" flexibleMaxX="YES" flexibleMaxY="YES"/>
                        <subviews>
                            <imageView clipsSubviews="YES" userInteractionEnabled="NO" contentMode="scaleAspectFit" image="SplashScreenLogo" translatesAutoresizingMaskIntoConstraints="NO" id="EXPO-SplashScreen" userLabel="SplashScreen">
                                <rect key="frame" x="146.5" y="366" width="100" height="120"/>
                            </imageView>
                        </subviews>
                        <constraints>
                            <constraint firstItem="EXPO-SplashScreen" firstAttribute="centerY" secondItem="EXPO-ContainerView" secondAttribute="centerY" id="0VC-Wk-OaO"/>
                            <constraint firstItem="EXPO-SplashScreen" firstAttribute="centerX" secondItem="EXPO-ContainerView" secondAttribute="centerX" id="zR4-NK-mVN"/>
                            <constraint firstItem="EXPO-SplashScreen" firstAttribute="width" constant="100" id="W1d-Pl-Ln1"/>
                            <constraint firstItem="EXPO-SplashScreen" firstAttribute="height" constant="120" id="H1d-Pl-Ln1"/>
                        </constraints>
                        <color key="backgroundColor" name="SplashScreenBackground"/>
                    </view>
                </viewController>
                <placeholder placeholderIdentifier="IBFirstResponder" id="EXPO-PLACEHOLDER-1" userLabel="First Responder" sceneMemberID="firstResponder"/>
            </objects>
            <point key="canvasLocation" x="0.0" y="0.0"/>
        </scene>
    </scenes>
    <resources>
        <image name="SplashScreenLogo" width="100" height="120"/>
        <namedColor name="SplashScreenBackground">
            <color red="${r}" green="${g}" blue="${b}" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>
        </namedColor>
    </resources>
</document>
`);
    return cfg;
  }]);
}

// React Native's root view is white until JS draws; paint it navy so there is no flash between the
// launch screen and the intro's first frame.
function withRootView(config) {
  return withAppDelegate(config, (cfg) => {
    const marker = "// Extension point for config-plugins";
    const hook = `override func customize(_ rootView: UIView) {
    super.customize(rootView)
    rootView.backgroundColor = UIColor(named: "SplashScreenBackground")
  }`;
    if (cfg.modResults.language === "swift" && !cfg.modResults.contents.includes("SplashScreenBackground"))
      cfg.modResults.contents = cfg.modResults.contents.replace(marker, `${marker}\n\n  ${hook}`);
    return cfg;
  });
}

module.exports = (config) => withRootView(withIos(withWindow(withAndroid(config))));
