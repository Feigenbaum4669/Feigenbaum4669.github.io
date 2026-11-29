-- Renders the `ai-note` metadata field of a page as a short note under the
-- title block. Posts use it to state how an AI model was involved in the
-- writing and that the author has checked the result. Pages without the field
-- are left untouched; `ai-note: false` suppresses it.

function Pandoc(doc)
  local note = doc.meta["ai-note"]
  if note == nil or note == false then
    return nil
  end

  local inlines
  local kind = pandoc.utils.type(note)
  if kind == "Inlines" then
    inlines = note
  elseif kind == "Blocks" then
    inlines = pandoc.utils.blocks_to_inlines(note)
  else
    inlines = pandoc.Inlines(pandoc.Str(pandoc.utils.stringify(note)))
  end

  local div = pandoc.Div(pandoc.Para(inlines), pandoc.Attr("", { "os-ai-note" }))
  doc.blocks:insert(1, div)
  return doc
end
