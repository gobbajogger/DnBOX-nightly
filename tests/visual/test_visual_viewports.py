# SPDX-License-Identifier: GPL-3.0-only
"""Verify the complete sweep schedule and browser lifetimes without rendering."""
from contextlib import ExitStack
import io
import unittest
from unittest.mock import MagicMock, Mock, patch
from PIL import Image
import visual_gate as gate


class VisualViewportContract(unittest.TestCase):
    def run_sweep(self, reject_lane=False, reject_alias=False):
        events, captures, clicks, redirects = [], [], [], []
        image = io.BytesIO()
        Image.new('RGB', (2, 2)).save(image, format='PNG')
        playwright = MagicMock()
        playwright.__enter__.return_value = playwright

        def launch(**options):
            self.assertEqual(options, dict(chromium_sandbox=True, args=[
                '--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb']))
            events.append('launch')
            browser = MagicMock()
            browser.__enter__.return_value = browser
            browser.close.side_effect = lambda: events.append('close browser')
            browser.__exit__.side_effect = lambda *_: browser.close()

            def context(**options):
                size = tuple(options['viewport'].values())
                events.append(size)
                ctx = MagicMock()
                ctx.__enter__.return_value = ctx
                ctx.close.side_effect = lambda: events.append('close context')
                ctx.__exit__.side_effect = lambda *_: ctx.close()

                def page():
                    pg = Mock()
                    pg.evaluate.side_effect = lambda *args: [] if len(args)==2 else 0
                    pg.screenshot.return_value = image.getvalue()
                    compatibility = ('/remote/identity/index.html', '/remote/device/index.html')

                    def goto(url, **options):
                        pg.url = url
                        if url.endswith(compatibility):
                            self.assertEqual(options, {'wait_until':'commit'})

                    def wait_for_url(url, **options):
                        self.assertTrue(pg.url.endswith(compatibility))
                        self.assertEqual(url, 'http://127.0.0.1:49152/product-site/remote/')
                        self.assertEqual(options, {'wait_until':'load'})
                        redirects.append((size, pg.url))
                        if reject_alias:
                            raise TimeoutError('fixture never reached the canonical Remote')
                        pg.url = url

                    def add_style_tag(**_):
                        self.assertFalse(pg.url.endswith(compatibility),
                                         'The gate installed CSS in a redirect document')

                    pg.goto.side_effect = goto
                    pg.wait_for_url.side_effect = wait_for_url
                    pg.add_style_tag.side_effect = add_style_tag

                    def click(selector):
                        clicks.append((size, selector))
                        if reject_lane and selector == '#lane-param':
                            raise TimeoutError('fixture action timeout')

                    pg.click.side_effect = click
                    return pg

                ctx.new_page.side_effect = page
                return ctx

            browser.new_context.side_effect = context
            return browser

        playwright.chromium.launch.side_effect = launch
        def record(name, _png, results):
            captures.append(name)
            results.append((name, 'PASS', 0))

        with ExitStack() as stack:
            for module, attr, value in [
                (gate, 'sync_playwright', Mock(return_value=playwright)), (gate, 'port', Mock(return_value=49152)),
                (gate.subprocess, 'Popen', Mock()), (gate.time, 'sleep', Mock()),
                (gate, 'wait_network_quiet', Mock()),
                (gate, 'validate_capture_output', Mock()), (gate, 'write_actual_output', Mock()),
                (gate, 'assert_grid_continuity', Mock(return_value={'samples': 1})),
                (gate, 'ssim', Mock(return_value=.4)), (gate, 'current_header_actions', Mock()), (gate, 'compare', record),
                (gate, 'capture_full_page', Mock(return_value=image.getvalue())), (gate, 'ONLY', None),
            ]:
                stack.enter_context(patch.object(module, attr, value))
            if reject_lane:
                with self.assertRaisesRegex(RuntimeError, 'remote-lane-chance-1440x900.*fixture action timeout'):
                    gate.main()
            elif reject_alias:
                with self.assertRaisesRegex(RuntimeError, 'site-remote-identity-1440x900.*never reached the canonical Remote'):
                    gate.main()
            else:
                with self.assertRaises(SystemExit) as exit_:
                    gate.main()
                self.assertEqual(exit_.exception.code, 0)
        return events, captures, clicks, redirects

    def test_all_cases_keep_original_order_and_each_viewport_closes_before_next(self):
        events, captures, clicks, redirects = self.run_sweep()
        sizes = [(1440, 900), (1024, 640), (844, 390), (390, 844)]
        remote = ['sequence', 'lane-chance', 'lane-pitch', 'lane-pan', 'sound', 'mix', 'patterns',
                  'song', 'motion', 'files', 'drum909-sequence', 'drum808-sequence', 'breaks-sequence',
                  'miami-sequence', 'drum909-sound', 'drum808-sound', 'breaks-sound', 'miami-sound',
                  'projects-review', 'connection-unavailable']
        site = ['index', 'install', 'breaks', 'starting-breaks', 'projects', 'presets', 'presets-legacy',
                'manual', 'manual-original', 'manual-legacy', 'manual-projects-guide', 'manual-protocol',
                'builds', 'tools', 'help', 'new', 'remote-identity', 'remote-device']
        offline = ['x0x_installer', 'x0x_breaks', 'x0x_projects']
        names = [('remote', name) for name in remote] + [('site', name) for name in site] + [('offline', name) for name in offline]
        self.assertEqual(captures, [f'{prefix}-{name}-{w}x{h}' for w, h in sizes for prefix, name in names])
        self.assertEqual(events, [event for size in sizes for event in ('launch', size, 'close context', 'close browser')])
        actions = ['#lane-param'] * 6 + [f'[data-view="{view}"]' for view in ('sound', 'mix', 'patterns', 'song', 'locks', 'files')]
        actions += [f'[data-engine="{part}"]' for part in ('drum909', 'drum808', 'breaks', 'miami')]
        for part in ('drum909', 'drum808', 'breaks', 'miami'):
            actions += [f'[data-engine="{part}"]', '[data-view="sound"]']
        actions += ['[data-view="files"]', '[data-project-action="review"]', '#connect']
        self.assertEqual(clicks, [(size, action) for size in sizes for action in actions])
        self.assertEqual(redirects, [(size, f'http://127.0.0.1:49152/product-site/remote/{alias}/index.html')
                                     for size in sizes for alias in ('identity', 'device')])

    def test_failed_action_identifies_state_and_releases_the_browser(self):
        events, _, _, _ = self.run_sweep(reject_lane=True)
        self.assertEqual(events, ['launch', (1440, 900), 'close context', 'close browser'])

    def test_wrong_compatibility_destination_surfaces_failure_without_capture(self):
        events, captures, _, redirects = self.run_sweep(reject_alias=True)
        self.assertNotIn('site-remote-identity-1440x900', captures)
        self.assertEqual(len(redirects), 1)
        self.assertEqual(events, ['launch', (1440, 900), 'close context', 'close browser'])


if __name__ == '__main__':
    unittest.main()
