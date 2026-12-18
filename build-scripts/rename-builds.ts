import fs from "node:fs";
import path from "node:path";
import { getArchAndPlatform } from "./utils.ts";

const rootDir = path.join(import.meta.dirname, "..");
const versionFilePath = path.join(rootDir, "Version");
const buildDir = path.join(rootDir, "build");

let version = "";
try {
  version = fs.readFileSync(versionFilePath, "utf8").trim();
} catch (err) {
  console.error("Error reading Version file:", err);
  process.exit(1);
}

function renameBuild(arch: string, platform: string): void {
  if (platform === "linux") {
    const oldAppImage = path.join(buildDir, `VRCX_Version.AppImage`);
    const newAppImage = path.join(buildDir, `VRCXtra_${version}_${arch}.AppImage`);
    try {
      if (fs.existsSync(oldAppImage)) {
        fs.renameSync(oldAppImage, newAppImage);
        console.log(`Renamed: ${oldAppImage} -> ${newAppImage}`);
      } else {
        console.log(`File not found: ${oldAppImage}`);
      }
    } catch (err) {
      console.error("Error renaming files:", err);
      process.exit(1);
    }
  } else if (platform === "darwin") {
    const oldDmg = path.join(buildDir, `VRCX_Version.dmg`);
    const newDmg = path.join(buildDir, `VRCXtra_${version}_${arch}.dmg`);
    try {
      if (fs.existsSync(oldDmg)) {
        fs.renameSync(oldDmg, newDmg);
        console.log(`Renamed: ${oldDmg} -> ${newDmg}`);
      } else {
        console.log(`File not found: ${oldDmg}`);
      }
    } catch (err) {
      console.error("Error renaming files:", err);
      process.exit(1);
    }
  } else if (platform === "win32") {
    const oldSetup = path.join(buildDir, "VRCX_Version.exe");
    const newSetup = path.join(buildDir, `VRCXtra_${version}_Setup_${arch}.exe`);
    try {
      if (fs.existsSync(oldSetup)) {
        fs.renameSync(oldSetup, newSetup);
        console.log(`Renamed: ${oldSetup} -> ${newSetup}`);
      } else {
        console.log(`File not found: ${oldSetup}`);
      }
    } catch (err) {
      console.error("Error renaming files:", err);
      process.exit(1);
    }
  } else {
    console.log("No renaming needed for this platform.");
  }
}

const { arch, platform } = getArchAndPlatform();
renameBuild(arch, platform);
