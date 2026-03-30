// ============================================================
// src/core/LibraryScanner.ts
// ============================================================
import { App, TFile, Notice } from "obsidian";
import { DataStore } from "./DataStore";
import { EpubParser } from "./EpubParser";
import { Book, EpubMetadata } from "../models";

export class LibraryScanner {
	private app: App;
	private store: DataStore;

	constructor(app: App, store: DataStore) {
		this.app = app;
		this.store = store;
	}

	async scan(silent = false): Promise<ScanResult> {
		const folderPath = this.store.getLibraryFolder();
		const result: ScanResult = {
			added: 0,
			removed: 0,
			total: 0,
			errors: [],
		};

		const epubFiles = this.getEpubFiles(folderPath);
		result.total = epubFiles.length;

		if (epubFiles.length === 0 && !silent) {
			new Notice(
				`LDR Epub Reader: No .epub files found in "${folderPath}"`,
				5000,
			);
		}

		// Solo eliminar huérfanos en scans manuales (no silenciosos).
		// En scans silenciosos (startup, vault events) el vault puede no
		// haber indexado todos los archivos aún, causando falsos huérfanos.
		if (!silent) {
			const existingPaths = new Set(epubFiles.map((f) => f.path));
			const orphanIds = this.store.getOrphanedBookIds(existingPaths);
			for (const id of orphanIds) {
				await this.store.removeBook(id);
				result.removed++;
			}
		}

		// Procesar cada epub
		const existingByPath = new Map(
			this.store.getAllBooks().map((b) => [b.filePath, b]),
		);

		for (const file of epubFiles) {
			const existing = existingByPath.get(file.path);

			// Si ya existe y tiene metadatos completos, saltar
			if (existing && !this.needsMetadataRefresh(existing)) {
				continue;
			}

			try {
				const id = this.generateId(file.path);
				const oldData = existing || this.store.getBook(id);

				const book = await this.processEpubFile(file);

				// Preservar datos de usuario de la entrada anterior
				if (oldData) {
					book.categories = oldData.categories || [];
					book.isFinished = oldData.isFinished || false;
					book.dateAdded = oldData.dateAdded || book.dateAdded;
				}

				await this.store.upsertBook(book);
				if (!existing) result.added++;
			} catch (err) {
				const msg = `Error processing "${file.name}": ${err}`;
				result.errors.push(msg);
				console.error(`[LDR] ${msg}`);
			}
		}

		if (!silent) this.showScanNotice(result, folderPath);
		return result;
	}

	private needsMetadataRefresh(book: Book): boolean {
		return (
			!book.author ||
			book.author === "Unknown author" ||
			book.author === "Autor desconocido" ||
			!book.coverPath ||
			(!book.genre &&
				!book.synopsis &&
				!book.publishDate &&
				!book.language)
		);
	}

	private async processEpubFile(file: TFile): Promise<Book> {
		const buffer = await this.app.vault.readBinary(file);
		const meta = await EpubParser.parse(buffer);
		const coverPath = await this.saveCover(file, meta);
		const id = this.generateId(file.path);

		return {
			id,
			filePath: file.path,
			title: meta.title || this.titleFromFilename(file.name),
			author: meta.author || "Unknown author",
			coverPath,
			genre: meta.genre,
			synopsis: meta.synopsis,
			publishDate: meta.publishDate,
			language: meta.language,
			publisher: meta.publisher,
			isbn: meta.isbn,
			dateAdded: Date.now(),
			// Campos de usuario — siempre vacíos al crear (nunca se sobreescriben en scan)
			categories: [],
			isFinished: false,
			//isTop10: false,
			//top10Position: -1,
		};
	}

	private async saveCover(
		file: TFile,
		meta: EpubMetadata,
	): Promise<string | null> {
		if (!meta.coverBase64 || !meta.coverMimeType) return null;
		try {
			const coverFolder = `${this.store.getLibraryFolder()}/.ldr-covers`;
			const ext =
				meta.coverMimeType.split("/")[1]?.replace("jpeg", "jpg") ??
				"jpg";
			const coverFileName = `${this.generateId(file.path)}.${ext}`;
			const coverPath = `${coverFolder}/${coverFileName}`;
			const adapter = this.app.vault.adapter;
			if (!(await adapter.exists(coverFolder))) {
				await adapter.mkdir(coverFolder);
			}
			if (!(await adapter.exists(coverPath))) {
				const binary = this.base64ToArrayBuffer(meta.coverBase64);
				await adapter.writeBinary(coverPath, binary);
			}
			return coverPath;
		} catch (err) {
			console.warn("[LDR] Could not save cover:", err);
			return null;
		}
	}

	private getEpubFiles(folderPath: string): TFile[] {
		return this.app.vault
			.getFiles()
			.filter(
				(f) =>
					f.extension === "epub" &&
					f.path.startsWith(
						folderPath.endsWith("/")
							? folderPath
							: folderPath + "/",
					),
			);
	}

	generateId(filePath: string): string {
		let hash = 0;
		for (let i = 0; i < filePath.length; i++) {
			hash = (hash << 5) - hash + filePath.charCodeAt(i);
			hash = hash & hash;
		}
		return `book-${Math.abs(hash).toString(36)}`;
	}

	private titleFromFilename(filename: string): string {
		return filename
			.replace(/\.epub$/i, "")
			.replace(/[-_]/g, " ")
			.replace(/\b\w/g, (l) => l.toUpperCase());
	}

	private base64ToArrayBuffer(base64: string): ArrayBuffer {
		const bin = atob(base64);
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return bytes.buffer;
	}

	private showScanNotice(result: ScanResult, folderPath: string): void {
		const parts: string[] = [];
		if (result.added > 0) parts.push(`${result.added} book(s) added`);
		if (result.removed > 0) parts.push(`${result.removed} removed`);
		if (result.errors.length > 0)
			parts.push(`${result.errors.length} error(s)`);
		new Notice(
			parts.length === 0
				? `LDR: Library updated (${result.total} books)`
				: `LDR: ${parts.join(", ")}`,
			3000,
		);
	}
}

export interface ScanResult {
	added: number;
	removed: number;
	total: number;
	errors: string[];
}
