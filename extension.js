import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class FocusMatrixExtension {
    constructor() {
        this._windowCreatedId = null;
        this._matrixConfig = { rules: [] };
    }

    enable() {
        console.log('[Focus Matrix] Bootstrapping Core Engine...');
        
        this._loadConfig();

        // Phase 1 Skeleton: Hook into window creation for Auto-Move
        this._windowCreatedId = global.display.connect('window-created', (display, window) => {
            this._onWindowCreated(window);
        });
        
        // TODO: Register Main.wm.addKeybinding for Run-or-Raise
    }

    disable() {
        console.log('[Focus Matrix] Shutting down...');
        
        if (this._windowCreatedId) {
            global.display.disconnect(this._windowCreatedId);
            this._windowCreatedId = null;
        }
        
        // TODO: Unregister keybindings
    }

    _loadConfig() {
        try {
            const configPath = GLib.build_filenamev([GLib.get_home_dir(), '.config', 'focus-matrix', 'config.json']);
            const file = Gio.File.new_for_path(configPath);
            
            if (!file.query_exists(null)) {
                console.warn(`[Focus Matrix] Config file not found at ${configPath}. Using empty ruleset.`);
                return;
            }

            const [success, contents] = file.load_contents(null);
            if (success) {
                const decoder = new TextDecoder('utf-8');
                const jsonString = decoder.decode(contents);
                this._matrixConfig = JSON.parse(jsonString);
                console.log(`[Focus Matrix] Loaded ${this._matrixConfig.rules?.length || 0} rules from config.`);
            }
        } catch (e) {
            console.error(`[Focus Matrix] Failed to parse config.json: ${e.message}`);
        }
    }

    _onWindowCreated(window) {
        const appId = window.get_wm_class() || window.get_wm_class_instance();
        // DEBUG: console.log(`[Focus Matrix] New window detected: ${appId}`);
        // TODO: Apply workspace routing logic based on JSON matrix
    }
}
