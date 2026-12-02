import { isVisited, markVisited } from './elements';

/** Matches the sentence Props Bot places directly before the merge commit block. */
const PROPS_INTRO =
	/If you['’]re merging code through a pull request on GitHub,\s*copy and paste the following into the bottom of the merge commit message\./i;

/** Matches a single valid line inside a Props Bot GitHub merge commit block. */
const PROPS_LINE =
	/^(?:Co-authored-by:\s+.+<[^>]+>|Unlinked contributors:\s+.+\.)$/i;

/** Matches containers holding GitHub's pull request merge confirmation form. */
const MERGE_BOX_SELECTOR =
	'[data-testid="mergebox-partial"], .merge-message, .js-merge-pr';

/** Selects GitHub's pull request merge commit extended description textarea. */
const MERGE_MESSAGE_SELECTOR = [
	'[data-testid="mergebox-partial"] textarea[placeholder^="Add an optional extended description"]',
	'textarea#merge_message_field',
].join( ', ' );

/** Matches confirm buttons for squash-and-merge (including auto-merge). */
const SQUASH_CONFIRM_BUTTON = /\bconfirm\b.*\bsquash\b/i;

/** `data-` attribute marking the Undo/Redo note inserted after the textarea. */
const PROPS_NOTE_ATTR = 'wogPropsNote';

/** Textareas we are watching for user edits while waiting for Props Bot. */
const watchedForEdits = new WeakSet< HTMLTextAreaElement >();

/**
 * Extracts raw code-block text from the element following a Props Bot prompt.
 *
 * GitHub wraps fenced code blocks in `.snippet-clipboard-content` alongside a
 * copy button, so we prefer `pre code` over `element.textContent` to avoid
 * picking up button labels or tooltips.
 *
 * @param element Sibling element immediately following the intro paragraph.
 */
function extractCodeBlockText( element: Element | null ): string | null {
	if ( ! element ) {
		return null;
	}

	if ( element.tagName === 'PRE' ) {
		return (
			element.querySelector( 'code' )?.textContent ?? element.textContent
		);
	}

	const code =
		element.querySelector( 'pre code' ) ?? element.querySelector( 'pre' );

	if ( code ) {
		return code.textContent;
	}

	return element.getAttribute( 'data-snippet-clipboard-copy-content' );
}

/**
 * Normalizes and validates a candidate Props Bot code block.
 *
 * Every non-empty line must be either a `Co-authored-by:` trailer or an
 * `Unlinked contributors:` line, so unrelated code snippets are never
 * inserted into a commit message.
 *
 * @param raw Raw text extracted from the code block.
 */
function normalizePropsBlock( raw: string ): string | null {
	const lines = raw
		.replace( /\r\n?/g, '\n' )
		.trim()
		.split( '\n' )
		.map( ( line ) => line.trimEnd() );

	if ( lines.length === 0 || lines.every( ( line ) => line.length === 0 ) ) {
		return null;
	}

	for ( const line of lines ) {
		if ( line.length > 0 && ! PROPS_LINE.test( line ) ) {
			return null;
		}
	}

	return lines.join( '\n' ).replace( /\n{3,}/g, '\n\n' );
}

/**
 * Finds the most recent Props Bot GitHub merge-commit snippet within a root.
 *
 * Supports both standalone Props Bot comments and embedded sections such as
 * Gutenberg's consolidated PR meta comment, while ignoring quoted text.
 *
 * @param root Document or element to search.
 */
export function findProps( root: ParentNode ): string | null {
	let latest: string | null = null;

	for ( const paragraph of root.querySelectorAll( 'p' ) ) {
		if ( paragraph.closest( 'blockquote' ) ) {
			continue;
		}

		const text = paragraph.textContent?.trim();

		if ( ! text || ! PROPS_INTRO.test( text ) ) {
			continue;
		}

		const raw = extractCodeBlockText( paragraph.nextElementSibling );

		if ( ! raw ) {
			continue;
		}

		const props = normalizePropsBlock( raw );

		if ( props ) {
			latest = props;
		}
	}

	return latest;
}

/**
 * Extracts unique `Signed-off-by:` trailers from a commit message.
 *
 * Per the WordPress Core Handbook, existing DCO sign-offs stay in place above
 * the `Unlinked contributors:` and `Co-authored-by:` lines.
 *
 * @param message Existing merge commit description.
 */
function extractSignedOffBy( message: string ): string[] {
	const signoffs = new Set< string >();

	for ( const match of message.matchAll(
		/^[ \t]*signed-off-by:[ \t]*(.+?)[ \t]*$/gim
	) ) {
		const signer = match[ 1 ];

		if ( signer ) {
			signoffs.add( `Signed-off-by: ${ signer }` );
		}
	}

	return [ ...signoffs ];
}

/**
 * Returns whether the merge confirmation form containing a textarea is in
 * squash-and-merge mode.
 *
 * @param textarea Merge commit description textarea.
 */
export function isSquashMerge( textarea: HTMLTextAreaElement ): boolean {
	if ( textarea.closest( '.is-squashing' ) ) {
		return true;
	}

	const form = textarea.closest(
		'form, [data-testid="mergebox-partial"], .merge-message'
	);

	if ( ! form ) {
		return false;
	}

	if ( form.querySelector( 'button[value="squash"]' ) ) {
		return true;
	}

	for ( const button of form.querySelectorAll( 'button' ) ) {
		if (
			button.textContent &&
			SQUASH_CONFIRM_BUTTON.test( button.textContent )
		) {
			return true;
		}
	}

	return false;
}

/**
 * Builds the updated merge commit description with the given props block, or
 * returns `null` when no change is needed.
 *
 * On squash merges, GitHub pre-fills the textarea with a noisy list of
 * individual commits and noreply co-authors; this clears it while preserving
 * `Signed-off-by:` trailers. On regular merge commits, the existing message
 * (typically the PR title) is kept and props are appended after a blank line.
 *
 * @param originalMessage Current contents of the merge description textarea.
 * @param props           Normalized Props Bot snippet.
 * @param isSquash        Whether the pull request is being squash-merged.
 */
export function formatMergeMessage(
	originalMessage: string,
	props: string,
	isSquash: boolean
): string | null {
	const normalizedOriginal = originalMessage.replace( /\r\n?/g, '\n' ).trim();

	if ( isSquash ) {
		const signoffs = extractSignedOffBy( normalizedOriginal );
		const updated =
			signoffs.length > 0
				? `${ signoffs.join( '\n' ) }\n\n${ props }`
				: props;

		return updated === normalizedOriginal ? null : updated;
	}

	if ( ! normalizedOriginal ) {
		return props;
	}

	if ( normalizedOriginal.includes( props ) ) {
		return null;
	}

	return `${ normalizedOriginal }\n\n${ props }`;
}

/**
 * Sets a textarea's value in a way that React's controlled inputs pick up.
 *
 * @param textarea Target textarea element.
 * @param value    New value to assign.
 */
function setTextareaValue(
	textarea: HTMLTextAreaElement,
	value: string
): void {
	const setter = Object.getOwnPropertyDescriptor(
		HTMLTextAreaElement.prototype,
		'value'
	)?.set;

	if ( setter ) {
		setter.call( textarea, value );
	} else {
		textarea.value = value;
	}

	textarea.dispatchEvent( new Event( 'input', { bubbles: true } ) );
}

/**
 * Appends a subtle note with an Undo/Redo button beneath the merge textarea,
 * matching GitHub's native styling.
 *
 * @param textarea        Merge commit description textarea.
 * @param originalMessage Value before props were inserted.
 * @param updatedMessage  Value after props were inserted.
 */
function attachUndoNote(
	textarea: HTMLTextAreaElement,
	originalMessage: string,
	updatedMessage: string
): void {
	const mergeBox = textarea.closest( MERGE_BOX_SELECTOR );
	mergeBox
		?.querySelectorAll( `[data-wog-props-note]` )
		.forEach( ( existing ) => existing.remove() );

	const anchor = textarea.closest( 'div[data-has-label]' ) ?? textarea;

	const container = document.createElement( 'div' );
	container.className = 'flex-self-stretch';
	container.dataset[ PROPS_NOTE_ATTR ] = 'true';

	const note = document.createElement( 'p' );
	note.className = 'note';
	note.append( 'Props added by WordPressers on GitHub. ' );

	const button = document.createElement( 'button' );
	button.type = 'button';
	button.className = 'btn-link';
	button.textContent = 'Undo';

	let isUndoing = false;
	let lastWritten = updatedMessage;

	const onTextareaInput = () => {
		if ( textarea.value !== lastWritten ) {
			button.disabled = true;
			textarea.removeEventListener( 'input', onTextareaInput );
		}
	};

	textarea.addEventListener( 'input', onTextareaInput );

	button.addEventListener( 'click', () => {
		if ( textarea.value !== lastWritten ) {
			button.disabled = true;
			textarea.removeEventListener( 'input', onTextareaInput );
			return;
		}

		isUndoing = ! isUndoing;
		lastWritten = isUndoing ? originalMessage : updatedMessage;
		setTextareaValue( textarea, lastWritten );
		button.textContent = isUndoing ? 'Redo' : 'Undo';
	} );

	note.append( button );
	container.append( note );
	anchor.insertAdjacentElement( 'afterend', container );
}

/**
 * Populates any open pull request merge commit description textarea with the
 * Props Bot snippet found on the page.
 *
 * Returns whether any textarea was updated.
 *
 * @param root Document or element to search.
 */
export function addPropsToMergeMessage( root: ParentNode ): boolean {
	const textareas = [
		...root.querySelectorAll< HTMLTextAreaElement >(
			MERGE_MESSAGE_SELECTOR
		),
	].filter( ( textarea ) => ! isVisited( textarea ) );

	if ( textareas.length === 0 ) {
		return false;
	}

	const props = findProps( root );

	if ( ! props ) {
		// If the user edits the textarea before Props Bot loads, don't
		// overwrite their text later.
		for ( const textarea of textareas ) {
			if ( ! watchedForEdits.has( textarea ) ) {
				watchedForEdits.add( textarea );
				textarea.addEventListener( 'input', ( event ) => {
					if ( event.isTrusted ) {
						markVisited( textarea );
					}
				} );
			}
		}

		return false;
	}

	let updated = false;

	for ( const textarea of textareas ) {
		markVisited( textarea );

		const originalMessage = textarea.value;
		const updatedMessage = formatMergeMessage(
			originalMessage,
			props,
			isSquashMerge( textarea )
		);

		if ( updatedMessage === null ) {
			continue;
		}

		setTextareaValue( textarea, updatedMessage );
		attachUndoNote( textarea, originalMessage, updatedMessage );
		updated = true;
	}

	return updated;
}
