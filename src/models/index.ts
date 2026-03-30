// ============================================================
// src/models/index.ts
// Interfaces y tipos centrales del plugin LDR Epub Reader
// ============================================================

// ── BOOK ─────────────────────────────────────────────────────

export interface Book {
	/** Hash único generado desde el filePath */
	id: string;
	/** Ruta absoluta del archivo .epub dentro del vault */
	filePath: string;
	/** Título extraído del epub (dc:title) */
	title: string;
	/** Autor(es) del libro (dc:creator) */
	author: string;
	/** Ruta de la portada extraída o custom (null si no tiene) */
	coverPath: string | null;
	/** Género literario (dc:subject / dc:type) */
	genre: string;
	/** Sinopsis del libro (dc:description) */
	synopsis: string;
	/** Fecha de publicación del libro (dc:date) */
	publishDate: string;
	/** Idioma del libro (dc:language) */
	language: string;
	/** Editorial (dc:publisher) */
	publisher: string;
	/** ISBN si está disponible (dc:identifier) */
	isbn: string;
	/** Fecha en que se añadió a la biblioteca */
	dateAdded: number; // timestamp ms
	/** Categorías asignadas por el usuario */
	categories: string[];
	/** Marcado como terminado */
	isFinished: boolean;
	/** Incluido en el carrusel Top 10 */
	//isTop10: boolean;
	/** Posición en el Top 10 (0-9), -1 si no está */
	//top10Position: number;
}

// ── READING STATE ─────────────────────────────────────────────

export interface ReadingState {
	/** ID del libro al que pertenece este estado */
	bookId: string;
	/**
	 * CFI (Canonical Fragment Identifier) de epub.js
	 * Guarda la posición exacta dentro del epub, independiente
	 * de fuente/tamaño (más confiable que número de página)
	 */
	cfi: string;
	/** Número de página actual (calculado dinámicamente) */
	currentPage: number;
	/** Total de páginas (cambia con ajustes tipográficos) */
	totalPages: number;
	/** ID del capítulo actual (href del spine) */
	currentChapterId: string;
	/** Porcentaje de lectura (0–100) */
	progress: number;
	/** Timestamp de la última lectura */
	lastReadAt: number;
}

// ── READER SETTINGS ───────────────────────────────────────────

export type BgColor = "white" | "black" | "sepia" | "gray" | "transparent";
export type FontFamily =
	| "Literata" // fuente literaria (lectura cómoda)
	| "Georgia" // serif clásica
	| "Inter" // sans-serif moderna
	| "OpenDyslexic" // accesibilidad
	| "SourceCodePro"; // monospace

export interface ReaderSettings {
	/** Color de fondo del área de lectura */
	bgColor: BgColor;
	/** Familia de fuente seleccionada */
	fontFamily: FontFamily;
	/** Tamaño de fuente en px */
	fontSize: number;
	/** Margen lateral del texto en px */
	margin: number;
	/** Interlineado (line-height), valor decimal ej: 1.6 */
	lineSpacing: number;
	/**
	 * Brillo del texto (0–100).
	 * Fondo blanco: ajusta opacidad del texto (más bajo = más gris).
	 * Fondo negro: ajusta claridad del texto (más alto = más blanco).
	 * Fondo sepia/gris: igual que blanco.
	 */
	brightness: number;
	/** Orientación forzada (auto = sigue el dispositivo) */
	orientation: "auto" | "portrait" | "landscape";
	/** Estado de pantalla completa */
	isFullscreen: boolean;
	/** Color de texto en modo transparente */
	transparentTextColor: "white" | "black";
}

// ── PLUGIN SETTINGS (configuración del SettingTab) ───────────

export interface PluginSettings {
	/** Carpeta del vault donde están los .epub (relativa al vault root) */
	libraryFolder: string;
	/** Ajustes del lector (persistidos globalmente) */
	readerSettings: ReaderSettings;
}

// ── PLUGIN DATA (todo lo que se persiste con saveData) ────────

export interface PluginData {
	/** Versión del esquema de datos (para migraciones futuras) */
	schemaVersion: number;
	/** Configuración del plugin */
	settings: PluginSettings;
	/** Biblioteca de libros indexados */
	library: Record<string, Book>;
	/** Estado de lectura por bookId */
	readingStates: Record<string, ReadingState>;
	/** Categorías creadas por el usuario */
	categories: Category[];
}

// ── CATEGORY ──────────────────────────────────────────────────

export interface Category {
	/** ID único de la categoría */
	id: string;
	/** Nombre mostrado al usuario */
	name: string;
	/** Timestamp de creación */
	createdAt: number;
}

// ── EPUB METADATA (resultado del parser, antes de crear Book) ─

export interface EpubMetadata {
	title: string;
	author: string;
	genre: string;
	synopsis: string;
	publishDate: string;
	language: string;
	publisher: string;
	isbn: string;
	/** Base64 de la imagen de portada, null si no tiene */
	coverBase64: string | null;
	/** Mime type de la portada: image/jpeg, image/png, etc. */
	coverMimeType: string | null;
}

// ── DEFAULTS ──────────────────────────────────────────────────

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
	bgColor: "white",
	fontFamily: "Georgia",
	fontSize: 18,
	margin: 32,
	lineSpacing: 1.7,
	brightness: 80,
	orientation: "auto",
	isFullscreen: false,
	transparentTextColor: "black",
};

export const DEFAULT_PLUGIN_SETTINGS: PluginSettings = {
	libraryFolder: "Books",
	readerSettings: DEFAULT_READER_SETTINGS,
};

export const DEFAULT_PLUGIN_DATA: PluginData = {
	schemaVersion: 1,
	settings: DEFAULT_PLUGIN_SETTINGS,
	library: {},
	readingStates: {},
	categories: [],
};
