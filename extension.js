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
        // Wait until the next idle loop so WindowTracker has time to identify the app
        GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            if (!window || window.is_destroyed()) return GLib.SOURCE_REMOVE;

            const tracker = Shell.WindowTracker.get_default();
            const app = tracker.get_window_app(window);
            const appId = app ? app.get_id() : (window.get_wm_class() || "");
            
            if (!appId) return GLib.SOURCE_REMOVE;

            const rule = this._matrixConfig.rules?.find(r => 
                r.app_id.toLowerCase() === appId.toLowerCase() || 
                appId.toLowerCase().includes(r.app_id.replace('.desktop', '').toLowerCase())
            );

            if (rule && rule.workspace) {
                const targetIndex = rule.workspace - 1; // GNOME is 0-indexed
                const workspaceManager = global.workspace_manager;
                
                // Ensure the workspace exists (handling GNOME dynamic workspaces)
                while (workspaceManager.n_workspaces <= targetIndex) {
                    workspaceManager.append_new_workspace(false, global.get_current_time());
                }

                const targetWorkspace = workspaceManager.get_workspace_by_index(targetIndex);
                if (targetWorkspace && window.get_workspace() !== targetWorkspace) {
                    window.change_workspace(targetWorkspace);
                    console.log(`[Focus Matrix] Auto-Moved ${appId} to workspace ${rule.workspace}`);
                }
            }
            return GLib.SOURCE_REMOVE;
        });
    }
}
