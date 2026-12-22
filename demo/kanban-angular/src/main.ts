import 'zone.js';
// Vite demo uses JIT; the SDK library ships APF partial-Ivy for Angular CLI consumers.
import '@angular/compiler';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideSmartfront } from '@smartfront/angular';
import { App } from './App';
import { config } from './smartfront/integration';
import '../../demo-shared/styles.css';

void bootstrapApplication(App, {
  providers: [provideSmartfront(config)],
});
