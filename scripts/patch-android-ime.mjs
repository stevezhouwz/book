import fs from 'node:fs';
import path from 'node:path';

const androidRoot = path.resolve('src-tauri/gen/android/app/src/main');
const manifestPath = path.join(androidRoot, 'AndroidManifest.xml');

if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  if (/android:windowSoftInputMode="[^"]*"/.test(xml)) {
    xml = xml.replace(/android:windowSoftInputMode="[^"]*"/g, 'android:windowSoftInputMode="adjustResize"');
  } else {
    xml = xml.replace(/<activity\b/, '<activity android:windowSoftInputMode="adjustResize"');
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('[patch-android-ime] Patched AndroidManifest.xml -> adjustResize');
}

function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findMainActivity(full);
      if (hit) return hit;
    } else if (entry.name === 'MainActivity.kt') {
      return full;
    }
  }
  return null;
}

const ktPath = findMainActivity(path.join(androidRoot, 'java'));
if (ktPath) {
  const orig = fs.readFileSync(ktPath, 'utf8');
  const pkgMatch = orig.match(/^\s*package\s+[\w.]+/m);
  const pkgLine = pkgMatch ? pkgMatch[0] : 'package com.zhoudw.lumenledger';
  const nextKt = `${pkgLine}

import android.os.Bundle
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val root = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
      val imeBottom = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      view.setPadding(view.paddingLeft, view.paddingTop, view.paddingRight, imeBottom)
      insets
    }
  }
}
`;
  fs.writeFileSync(ktPath, nextKt, 'utf8');
  console.log('[patch-android-ime] Patched MainActivity.kt with IME WindowInsets listener');
} else {
  console.warn('[patch-android-ime] MainActivity.kt not found under', androidRoot);
}
