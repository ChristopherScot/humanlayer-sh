import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@humanlayer/ui/components/dialog'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, use, useState } from 'react'

import { HotkeyScopeBoundary } from '@/components/HotkeyScopeBoundary'
import { SyncContext } from '@/components/providers/SyncContext'
import { HOTKEY_SCOPES } from '@/hooks/hotkeys/scopes'
import { useArtifactContent } from '@/hooks/live-queries/useArtifactContent'
import { useTaskArtifactUrl } from '@/hooks/useTaskArtifactUrl'
import { getArtifactDisplayName, parseTaskArtifactPath, type TaskArtifactReference } from '@/lib/task-artifact-path'

/** Host paths identify synced artifacts, even when the reader is on a different machine. */
export function TaskDocumentLink({
	path,
	line: rawLine,
	children,
}: Record<string, unknown> & { children?: ReactNode }) {
	const line = typeof rawLine === 'string' && /^[1-9]\d*$/.test(rawLine) ? Number(rawLine) : undefined
	const sync = use(SyncContext)
	const [open, setOpen] = useState(false)
	const reference = typeof path === 'string' && parseTaskArtifactPath(path)
	if (!reference || !sync) return <span>{children}</span>
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<button
					type="button"
					title={typeof path === 'string' ? path : undefined}
					className="text-accent underline cursor-pointer"
				>
					{children}
				</button>
			</DialogTrigger>
			{open && (
				<HotkeyScopeBoundary
					scope={HOTKEY_SCOPES.ARTIFACT_FULLSCREEN}
					rootScopeDisabled
					componentName="TaskDocumentLink"
				>
					<DialogContent className="sm:max-w-4xl" aria-describedby={undefined}>
						<DialogTitle className="pr-6 break-words">
							{getArtifactDisplayName(reference.fileName)}
							{line && ` · Line ${line}`}
						</DialogTitle>
						<TaskDocumentSource reference={reference} line={line} />
					</DialogContent>
				</HotkeyScopeBoundary>
			)}
		</Dialog>
	)
}

function centerLine(element: HTMLElement | null) {
	element?.scrollIntoView({ block: 'center' })
}

function TaskDocumentSource({ reference, line }: { reference: TaskArtifactReference; line?: number }) {
	const { artifact, isMetadataLoading, url, error, isLoading } = useTaskArtifactUrl(reference)
	if (isMetadataLoading || isLoading) return <p>Loading document…</p>
	if (!artifact) return <p>Could not find this document in the task’s artifacts.</p>
	if (artifact.storage_type === 's3') {
		if (error || !url) return <p>Could not load this version of the document.</p>
		return <DownloadedSource artifactId={artifact.id} url={url} line={line} />
	}
	return <SyncedSource artifactId={artifact.id} line={line} />
}

function DownloadedSource({ artifactId, url, line }: { artifactId: string; url: string; line?: number }) {
	const { data, isPending, isError } = useQuery({
		queryKey: ['task-document-source', artifactId, url],
		queryFn: async ({ signal }) => {
			const response = await fetch(url, { signal })
			if (!response.ok) throw new Error(`HTTP ${response.status}`)
			return response.text()
		},
	})
	if (isPending) return <p>Loading document…</p>
	if (isError) return <p>Could not load this version of the document.</p>
	return <SourceLines content={data} line={line} />
}

function SyncedSource({ artifactId, line }: { artifactId: string; line?: number }) {
	const { content, isLoading } = useArtifactContent(artifactId)
	if (isLoading) return <p>Loading document…</p>
	if (content === undefined) return <p>Could not load this version of the document.</p>
	return <SourceLines content={content} line={line} />
}

function SourceLines({ content, line }: { content: string; line?: number }) {
	const lines = content.split('\n')
	const index = (line ?? 0) - 1
	const target = lines[index]
	return (
		<div className="max-h-[70vh] overflow-auto">
			{line !== undefined && target === undefined && <p>Line {line} is beyond the end of this version.</p>}
			<pre className="whitespace-pre-wrap break-words text-sm">
				{target === undefined ? (
					content
				) : (
					<>
						{lines.slice(0, index).join('\n')}
						{index > 0 && '\n'}
						<mark ref={centerLine}>{target || ' '}</mark>
						{index + 1 < lines.length && '\n'}
						{lines.slice(index + 1).join('\n')}
					</>
				)}
			</pre>
		</div>
	)
}
