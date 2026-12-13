local M = {}

function SampleClass:Load(xml)
	local x = 1
	if x then
		x = 2
	end
	return x
end

function calcs.helper(a)
	return a -- the helper's own line
end

data.table = {
	first = 1,
	nested = {
		[7] = "seven",
	},
}

local function twice()
	return "repeat me"
end

local function again()
	return "repeat me"
end

return M
