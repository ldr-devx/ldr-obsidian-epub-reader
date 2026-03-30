// ============================================================
// src/settings/SettingTab.ts
// Plugin settings panel in Obsidian Settings.
// ============================================================

import { App, PluginSettingTab, Setting, Notice } from "obsidian";
import type LdrEpubReaderPlugin from "../../main";

export class LdrSettingTab extends PluginSettingTab {
  plugin: LdrEpubReaderPlugin;

  constructor(app: App, plugin: LdrEpubReaderPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    // ── HEADER ──────────────────────────────────────────────
    containerEl.createEl("h2", { text: "LDR | Epub Reader" });
    containerEl.createEl("p", {
      text: "Configure your epub book library.",
      cls: "setting-item-description",
    });

    // ── LIBRARY FOLDER ───────────────────────────────────────
    new Setting(containerEl)
      .setName("Books folder")
      .setDesc(
        "Vault-relative path where your .epub files are stored. " +
          "The plugin scans this folder automatically on load."
      )
      .addText((text) => {
        text
          .setPlaceholder("Books")
          .setValue(this.plugin.store.getLibraryFolder())
          .onChange(async (value) => {
            const trimmed = value.trim().replace(/\/$/, "");
            await this.plugin.store.updateSettings({
              libraryFolder: trimmed || "Books",
            });
          });
      });

    // ── MANUAL SCAN BUTTON ───────────────────────────────────
    new Setting(containerEl)
      .setName("Update library")
      .setDesc(
        "Manually search for new .epub files in the configured folder. " +
          "Useful if books were added but didn't appear automatically."
      )
      .addButton((btn) => {
        btn
          .setButtonText("Scan now")
          .setCta()
          .onClick(async () => {
            btn.setButtonText("Scanning...").setDisabled(true);
            try {
              await this.plugin.scanner.scan(false);
            } finally {
              btn.setButtonText("Scan now").setDisabled(false);
            }
          });
      });

    // ── INFO SECTION ─────────────────────────────────────────
    containerEl.createEl("h3", { text: "Information" });

    const bookCount = this.plugin.store.getAllBooks().length;
    new Setting(containerEl)
      .setName("Books in library")
      .setDesc(`${bookCount} book(s) indexed`)
      .addExtraButton((btn) => {
        btn
          .setIcon("refresh-cw")
          .setTooltip("Refresh count")
          .onClick(() => this.display());
      });

    // ── DANGER ZONE ──────────────────────────────────────────
    containerEl.createEl("h3", { text: "Danger zone" });

    new Setting(containerEl)
      .setName("Clear library")
      .setDesc(
        "Removes all library data (indexed books, reading progress, categories). " +
          ".epub files are NOT deleted from the vault."
      )
      .addButton((btn) => {
        btn
          .setButtonText("Clear all data")
          .setWarning()
          .onClick(async () => {
            const confirmed = window.confirm(
              "Are you sure? All library data, reading progress, and categories will be removed. Your .epub files will remain intact."
            );
            if (!confirmed) return;
            await this.plugin.store.clearAll();
            new Notice("LDR Epub Reader: Library cleared.", 4000);
            this.display();
          });
      });
  }
}
