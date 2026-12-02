import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildManifest, TARGETS } from '../scripts/manifest.mjs';

const pkg = JSON.parse( await readFile( 'package.json', 'utf8' ) );

const manifests = Object.fromEntries(
	await Promise.all(
		TARGETS.map( async ( target ) => [
			target,
			await buildManifest( target ),
		] )
	)
);

/**
 * Collects every script the manifest asks the browser to load.
 *
 * @param manifest Generated manifest.
 */
function scripts( manifest: Record< string, any > ): string[] {
	return [
		manifest.background.service_worker,
		...( manifest.background.scripts ?? [] ),
		...manifest.content_scripts.flatMap(
			( entry: { js: string[] } ) => entry.js
		),
	].filter( Boolean );
}

describe( 'buildManifest', () => {
	it( 'rejects an unknown target', async () => {
		await expect( buildManifest( 'unknown' ) ).rejects.toThrow(
			'Unknown build target'
		);
	} );

	it.each( TARGETS )( 'builds a complete %s manifest', ( target ) => {
		expect( manifests[ target ] ).toMatchObject( {
			name: expect.any( String ),
			description: expect.any( String ),
			default_locale: 'en',
			icons: expect.any( Object ),
		} );
	} );

	it.each( TARGETS )(
		'takes the %s version from package.json',
		( target ) => {
			expect( manifests[ target ].version ).toBe( pkg.version );
		}
	);

	it( 'keeps shared metadata identical across browsers', () => {
		const shared = TARGETS.map( ( target ) => {
			const { name, description, version, icons } = manifests[ target ];
			return { name, description, version, icons };
		} );

		expect(
			new Set( shared.map( ( m ) => JSON.stringify( m ) ) ).size
		).toBe( 1 );
	} );

	it.each( TARGETS )( 'grants %s access to both hosts', ( target ) => {
		const manifest = manifests[ target ];
		const granted = [
			...( manifest.permissions ?? [] ),
			...( manifest.host_permissions ?? [] ),
		];

		expect( granted ).toEqual(
			expect.arrayContaining( [
				'https://github.com/*',
				'https://profiles.wordpress.org/*',
			] )
		);
	} );

	it.each( TARGETS )(
		'does not request unused permissions in %s',
		( target ) => {
			const permissions: string[] = manifests[ target ].permissions ?? [];

			expect( permissions ).not.toContain( 'storage' );
		}
	);

	it.each( TARGETS )(
		'only uses message placeholders the %s locale defines',
		async ( target ) => {
			const messages = JSON.parse(
				await readFile( 'assets/_locales/en/messages.json', 'utf8' )
			);
			const placeholders = [
				...JSON.stringify( manifests[ target ] ).matchAll(
					/__MSG_(\w+)__/g
				),
			].map( ( match ) => match[ 1 ] );

			expect( placeholders.length ).toBeGreaterThan( 0 );
			expect( Object.keys( messages ) ).toEqual(
				expect.arrayContaining( placeholders )
			);
		}
	);

	it.each( TARGETS )(
		'only references icons that exist in assets for %s',
		async ( target ) => {
			const icons = Object.values< string >( manifests[ target ].icons );

			expect( icons.length ).toBeGreaterThan( 0 );

			for ( const iconPath of icons ) {
				await expect(
					access( join( 'assets', iconPath.replace( /^\//, '' ) ) )
				).resolves.toBeUndefined();
			}
		}
	);

	it.each( TARGETS )(
		'only references scripts the %s build emits',
		async ( target ) => {
			const entryPoints = ( await readdir( 'src' ) )
				.filter( ( file ) => file.endsWith( '.ts' ) )
				.map( ( file ) => file.replace( /\.ts$/, '.js' ) );

			expect( entryPoints ).toEqual(
				expect.arrayContaining( scripts( manifests[ target ] ) )
			);
		}
	);
} );
