#!/usr/bin/env bash
# Read-only board queries for the work-issues skill. Writes nothing.
#   board.sh in-progress   numbers of the cards in "In progress"
#   board.sh ready         pick candidates in board order: open, Ready, no open blocker, no open
#                          sub-issue, in the lowest open version milestone or labelled observation
set -euo pipefail
export GH_CONFIG_DIR="$HOME/.quirenote/gh-config"
P=2; O=RomanKushyk; R=investment-tracker

items() {
  gh api graphql --paginate -f o=$O -F p=$P -f query='query($o:String!,$p:Int!,$endCursor:String){user(login:$o){projectV2(number:$p){items(first:100,after:$endCursor){pageInfo{hasNextPage endCursor} nodes{status:fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name}} content{... on Issue{number state title milestone{title} parent{number} labels(first:20){nodes{name}} blockedBy(first:50){nodes{number state}} subIssues(first:100){nodes{number state}}}}}}}}}' --jq "$1"
}

case "${1:-}" in
  in-progress)
    items '.data.user.projectV2.items.nodes[]|select(.status.name=="In progress")|.content.number'
    ;;
  ready)
    # Sorted, never listed and cut: an unsorted head hides the lowest version.
    MT=$(gh api "repos/$O/$R/milestones?state=open&per_page=100" --jq '[.[].title|select(test("^v[0-9]+[.][0-9]+[.][0-9]+$"))]|sort_by(.[1:]|split(".")|map(tonumber))|.[0]')
    echo "lowest open milestone: $MT"
    items '.data.user.projectV2.items.nodes[]|.status.name as $s|.content|select(.number)
      |[.labels.nodes[].name] as $l
      |select(.state=="OPEN" and $s=="Ready")
      |select(.milestone.title=="'"$MT"'" or ($l|index("observation")))
      |select(([.blockedBy.nodes[]|select(.state=="OPEN")]|length)==0)
      |select(([.subIssues.nodes[]|select(.state=="OPEN")]|length)==0)
      |"#\(.number) [\($l|join(" "))] ms:\(.milestone.title//"-") epic:\(.parent.number//"-") | \(.title)"'
    ;;
  *)
    echo "usage: board.sh in-progress | ready" >&2; exit 2
    ;;
esac
