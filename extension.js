import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class FocusMatrixExtension {
    constructor() {
        this._windowCreatedId = null;
    }

    enable() {
        console.log('[Focus Matrix] Bootstrapping Core Engine...');
        
        // Phase 1 Skeleton: Hook into window creation for Auto-Move
        this._windowCreatedId = global.display.connect('window-created', (display, window) => {
            this._onWindowCreated(window);
        });
        
        // TODO: Load config from ~/.config/agy-matrix/config.json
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

    _onWindowCreated(window) {
        const appId = window.get_wm_class() || window.get_wm_class_instance();
        // DEBUG: console.log(`[Focus Matrix] New window detected: ${appId}`);
        // TODO: Apply workspace routing logic based on JSON matrix
    }
}
