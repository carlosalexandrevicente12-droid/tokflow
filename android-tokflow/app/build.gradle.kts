import org.gradle.api.tasks.Copy

plugins {
    id("com.android.application")
}

val generatedTokFlowAssets = layout.buildDirectory.dir("generated/tokflow-assets")
val syncTokFlowAssets by tasks.registering(Copy::class) {
    from(rootProject.projectDir.parentFile) {
        include("index.html", "radar-lab.html", "radar-lab.css", "radar-lab.js")
    }
    into(generatedTokFlowAssets)
}

android {
    namespace = "music.xand.tokflow"
    compileSdk = 35

    defaultConfig {
        applicationId = "music.xand.tokflow"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets.getByName("main").assets.srcDir(generatedTokFlowAssets)
}

tasks.named("preBuild").configure {
    dependsOn(syncTokFlowAssets)
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
