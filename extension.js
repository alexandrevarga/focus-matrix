import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class FocusMatrixExtension {
    constructor() {
        this._windowCreatedId = null;
        this._matrixConfig = { rules: [] };
    }

    enable() {
        console.log('[Focus Matrix] Bootstrapping Core Engine...');
        
        this._appSystem = Shell.AppSystem.get_default();
        this._appSignals = new Map();
        this._keyGrabbers = new Map();
        
        // Dynamic Workspace Sanity Hack (Prevent GC of empty intermediate workspaces)
        this._injectionManager = new InjectionManager();
        this._injectionManager.overrideMethod(Main.wm._workspaceTracker, '_checkWorkspaces',
            originalMethod => this._getCheckWorkspaceOverride(originalMethod));
        
        this._loadConfig();

        // Phase 1: Auto-Move using Shell.App 'windows-changed' signal
        this._setupAppWatchers();
        
        // Phase 2: Declarative Run-or-Raise
        this._setupRunOrRaise();
    }

    disable() {
        console.log('[Focus Matrix] Shutting down...');
        
        this._injectionManager.clear();
        this._injectionManager = null;
        
        for (const [app, signalId] of this._appSignals.entries()) {
            app.disconnect(signalId);
        }
        this._appSignals.clear();
        this._appSystem = null;
        
        this._teardownRunOrRaise();
    }

    _getCheckWorkspaceOverride(originalMethod) {
        /* eslint-disable no-invalid-this */
        return function () {
            const keepAliveWorkspaces = [];
            let foundNonEmpty = false;
            for (let i = this._workspaces.length - 1; i >= 0; i--) {
                if (!foundNonEmpty) {
                    foundNonEmpty = this._workspaces[i].list_windows().some(
                        w => !w.is_on_all_workspaces());
                } else if (!this._workspaces[i]._keepAliveId) {
                    keepAliveWorkspaces.push(this._workspaces[i]);
                }
            }

            // make sure the original method only removes empty workspaces at the end
            keepAliveWorkspaces.forEach(ws => (ws._keepAliveId = 1));
            originalMethod.call(this);
            keepAliveWorkspaces.forEach(ws => delete ws._keepAliveId);

            return false;
        };
        /* eslint-enable no-invalid-this */
    }

    _setupRunOrRaise() {
        if (!this._matrixConfig.rules) return;

        this._matrixConfig.rules.forEach(rule => {
            if (!rule.keybind) return;
            
            const actionId = global.display.grab_accelerator(rule.keybind, Meta.KeyBindingFlags.NONE);
            if (actionId === Meta.KeyBindingAction.NONE) {
                const errorMsg = `Failed to grab '${rule.keybind}' for ${rule.app_id}. The system or another extension might already be using this shortcut.`;
                console.error(`[Focus Matrix] ${errorMsg}`);
                Main.notify('Focus Matrix: Shortcut Collision', errorMsg);
                return;
            }
            
            const name = Meta.external_binding_name_for_action(actionId);
            Main.wm.allowKeybinding(name, Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW);
            
            this._keyGrabbers.set(actionId, rule.app_id);
            console.log(`[Focus Matrix] Bound ${rule.keybind} to ${rule.app_id}`);
        });

        this._accelSignalId = global.display.connect('accelerator-activated', (display, actionId) => {
            if (this._keyGrabbers.has(actionId)) {
                const appId = this._keyGrabbers.get(actionId);
                const app = this._appSystem.lookup_app(appId);
                if (app) {
                    if (app.get_state() === Shell.AppState.RUNNING) {
                        console.log(`[Focus Matrix] Run-or-Raise: Focusing ${appId}`);
                        app.activate();
                    } else {
                        console.log(`[Focus Matrix] Run-or-Raise: Launching ${appId}`);
                        app.open_new_window(-1);
                    }
                }
            }
        });
    }

    _teardownRunOrRaise() {
        for (const actionId of this._keyGrabbers.keys()) {
            global.display.ungrab_accelerator(actionId);
            const name = Meta.external_binding_name_for_action(actionId);
            Main.wm.allowKeybinding(name, Shell.ActionMode.NONE);
        }
        this._keyGrabbers.clear();

        if (this._accelSignalId) {
            global.display.disconnect(this._accelSignalId);
            this._accelSignalId = null;
        }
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

    _setupAppWatchers() {
        if (!this._matrixConfig.rules) return;

        this._matrixConfig.rules.forEach(rule => {
            const appId = rule.app_id;
            const app = this._appSystem.lookup_app(appId);
            
            if (!app) {
                console.warn(`[Focus Matrix] App not found in system: ${appId}`);
                return;
            }

            // Store the current windows so we only move NEW ones
            let currentWindows = app.get_windows();

            const signalId = app.connect('windows-changed', () => {
                const newWindows = app.get_windows();
                
                // CRITICAL FIX: If a window is moved across workspaces, GNOME sometimes drops it
                // from get_windows() for a microsecond. We must keep tracking it to prevent 
                // phantom teleports of existing windows.
                newWindows.push(...currentWindows.filter(w => {
                    return !newWindows.includes(w) && w.get_compositor_private() !== null;
                }));

                // Find windows that were genuinely just added
                const addedWindows = newWindows.filter(w => !currentWindows.includes(w));
                
                addedWindows.forEach(window => {
                    this._moveWindow(window, rule.workspace);
                });
                
                // Update our state
                currentWindows = newWindows;
            });

            this._appSignals.set(app, signalId);
            console.log(`[Focus Matrix] Watching windows for: ${appId} -> WS ${rule.workspace}`);
        });
    }

    _moveWindow(window, targetWorkspaceIndex) {
        if (window.skip_taskbar || window.is_on_all_workspaces()) return;

        const targetIndex = targetWorkspaceIndex - 1; // JSON is 1-indexed, GNOME is 0-indexed
        const workspaceManager = global.workspace_manager;
        
        // Ensure the workspace exists (handling GNOME dynamic workspaces)
        while (workspaceManager.n_workspaces <= targetIndex) {
            workspaceManager.append_new_workspace(false, global.get_current_time());
        }

        const targetWorkspace = workspaceManager.get_workspace_by_index(targetIndex);
        if (targetWorkspace && window.get_workspace() !== targetWorkspace) {
            window.change_workspace(targetWorkspace);
            console.log(`[Focus Matrix] Auto-Moved window to workspace ${targetWorkspaceIndex}`);
        }
    }
}
